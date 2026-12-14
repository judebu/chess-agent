package chess.web;

import org.springframework.http.HttpStatus;

final class ApiProblem extends RuntimeException {
    final HttpStatus status;
    final String code;

    ApiProblem(HttpStatus status, String code, String message) {
        super(message);
        this.status = status;
        this.code = code;
    }

    static ApiProblem bad(String code, String message) {
        return new ApiProblem(HttpStatus.BAD_REQUEST, code, message);
    }

    static ApiProblem timeout() {
        return new ApiProblem(HttpStatus.GATEWAY_TIMEOUT, "TIMEOUT", "The engine request ran out of time. Try again.");
    }

    record Body(String code, String message) {}
}
