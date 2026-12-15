package chess.web;

import java.util.Arrays;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.core.Ordered;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import org.springframework.web.filter.CorsFilter;

@SpringBootApplication
public class ChessApplication {
    public static void main(String[] args) { SpringApplication.run(ChessApplication.class, args); }

    @Bean
    FilterRegistrationBean<CorsFilter> apiCors(@Value("${chess.site-origin}") String siteOrigin,
                                               @Value("${chess.allowed-origins}") String allowedOrigins) {
        List<String> origins = Arrays.stream(String.join(",", siteOrigin, allowedOrigins).split(","))
            .map(String::trim).filter(origin -> !origin.isEmpty()).toList();
        if (origins.contains("*")) throw new IllegalArgumentException("Configure explicit CORS origins");
        CorsConfiguration cors = new CorsConfiguration();
        cors.setAllowedOrigins(origins);
        cors.setAllowedMethods(List.of("GET", "POST"));
        cors.setAllowedHeaders(List.of("Content-Type"));
        cors.setExposedHeaders(List.of("Retry-After"));
        cors.setMaxAge(600L);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/**", cors);
        FilterRegistrationBean<CorsFilter> registration = new FilterRegistrationBean<>(new CorsFilter(source));
        registration.setOrder(Ordered.HIGHEST_PRECEDENCE);
        return registration;
    }
}
