package chess.web;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ReadListener;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletInputStream;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
final class RequestLimits extends OncePerRequestFilter {
    private static final int MAX_BODY_BYTES = 16 * 1024;
    private static final int MAX_PEERS = 4096;
    private final Map<String, Integer> requestCounts = new HashMap<>();
    private final int maxRequests;
    private final ObjectMapper json;
    private long windowStart = System.nanoTime();

    RequestLimits(@Value("${chess.requests-per-minute}") int maxRequests, ObjectMapper json) {
        if (maxRequests < 1) throw new IllegalArgumentException("Request rate must be positive");
        this.maxRequests = maxRequests;
        this.json = json;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !"POST".equals(request.getMethod());
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
        throws IOException, ServletException {
        int retry = retryAfter(request.getRemoteAddr());
        if (retry > 0) {
            response.setHeader("Retry-After", Integer.toString(retry));
            error(response, 429, "RATE_LIMIT", "Too many engine requests. Try again shortly.");
            return;
        }
        if (request.getContentLengthLong() > MAX_BODY_BYTES) {
            error(response, 413, "BODY_TOO_LARGE", "Engine requests must be at most 16 KiB.");
            return;
        }
        byte[] body = request.getInputStream().readNBytes(MAX_BODY_BYTES + 1);
        if (body.length > MAX_BODY_BYTES) {
            error(response, 413, "BODY_TOO_LARGE", "Engine requests must be at most 16 KiB.");
            return;
        }
        chain.doFilter(new HttpServletRequestWrapper(request) {
            @Override
            public ServletInputStream getInputStream() {
                var input = new ByteArrayInputStream(body);
                return new ServletInputStream() {
                    @Override public int read() { return input.read(); }
                    @Override public int read(byte[] bytes, int off, int len) { return input.read(bytes, off, len); }
                    @Override public boolean isFinished() { return input.available() == 0; }
                    @Override public boolean isReady() { return true; }
                    @Override public void setReadListener(ReadListener listener) { throw new UnsupportedOperationException(); }
                };
            }
        }, response);
    }

    private synchronized int retryAfter(String peer) {
        long now = System.nanoTime();
        long window = TimeUnit.MINUTES.toNanos(1);
        if (now - windowStart >= window) {
            windowStart = now;
            requestCounts.clear();
        }
        int used = requestCounts.getOrDefault(peer, 0);
        if (used >= maxRequests || (used == 0 && requestCounts.size() >= MAX_PEERS)) {
            return (int) (TimeUnit.NANOSECONDS.toSeconds(window - (now - windowStart)) + 1);
        }
        requestCounts.put(peer, used + 1);
        return 0;
    }

    private void error(HttpServletResponse response, int status, String code, String message) throws IOException {
        response.setStatus(status);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        json.writeValue(response.getOutputStream(), new ApiProblem.Body(code, message));
    }
}
