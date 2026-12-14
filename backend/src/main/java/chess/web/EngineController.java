package chess.web;

import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestController
@RequestMapping(value = "/api", produces = MediaType.APPLICATION_JSON_VALUE)
final class EngineController {
    private final EngineService engine;

    EngineController(EngineService engine) { this.engine = engine; }

    @GetMapping("/health")
    Map<String, Object> health() { return Map.of("status", "ok", "modelLoaded", true); }

    @GetMapping("/engine/info")
    EngineService.Info info() { return engine.info(); }

    @PostMapping(value = "/engine/evaluate", consumes = MediaType.APPLICATION_JSON_VALUE)
    EngineService.Evaluation evaluate(@RequestBody EngineService.EvaluateRequest request) { return engine.evaluate(request); }

    @PostMapping(value = "/engine/move", consumes = MediaType.APPLICATION_JSON_VALUE)
    EngineService.MoveResponse move(@RequestBody EngineService.MoveRequest request) { return engine.move(request); }
}

@RestControllerAdvice
final class EngineErrors {
    private static final Logger log = LoggerFactory.getLogger(EngineErrors.class);

    @ExceptionHandler(ApiProblem.class)
    ResponseEntity<ApiProblem.Body> problem(ApiProblem error) {
        var response = ResponseEntity.status(error.status);
        if (error.status == HttpStatus.SERVICE_UNAVAILABLE) response.header("Retry-After", "2");
        return response.body(new ApiProblem.Body(error.code, error.getMessage()));
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    ResponseEntity<ApiProblem.Body> invalidJson() {
        return problem(ApiProblem.bad("INVALID_JSON", "Send a JSON object with the documented field names and types."));
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<ApiProblem.Body> unexpected(Exception error) {
        if (error instanceof ErrorResponse response) {
            return ResponseEntity.status(response.getStatusCode()).headers(response.getHeaders())
                .body(new ApiProblem.Body("REQUEST_ERROR", "The request could not be processed."));
        }
        log.error("Engine request failed", error);
        return problem(new ApiProblem(HttpStatus.INTERNAL_SERVER_ERROR, "ENGINE_ERROR", "The engine could not complete the request."));
    }
}
