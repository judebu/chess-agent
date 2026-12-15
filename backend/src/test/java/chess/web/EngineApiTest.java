package chess.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.github.bhlangonijr.chesslib.Piece;
import com.github.bhlangonijr.chesslib.Square;
import com.github.bhlangonijr.chesslib.move.Move;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import src.pas.chess.core.LogisticModel;

@SpringBootTest(properties = "chess.allowed-origins=http://localhost:3000")
@AutoConfigureMockMvc
class EngineApiTest {
    private static final Path MODEL = Path.of("../params.model");
    private static final String WHITE_MATE_IN_ONE = "7k/5Q2/6K1/8/8/8/8/8 w - - 0 1";
    private static final String BLACK_MATE_IN_ONE = "8/8/8/8/8/6k1/5q2/7K b - - 0 1";

    @Autowired MockMvc mvc;
    @Autowired EngineService engine;

    @Test
    void initializesModelAndReportsItsArchitecture() throws Exception {
        mvc.perform(get("/api/health")).andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("ok")).andExpect(jsonPath("$.modelLoaded").value(true));
        mvc.perform(get("/api/engine/info")).andExpect(status().isOk())
            .andExpect(jsonPath("$.featureCount").value(11)).andExpect(jsonPath("$.parameterCount").value(12));
        assertThatThrownBy(() -> LogisticModel.load(Path.of("missing.model"))).isInstanceOf(java.io.IOException.class);
    }

    @Test
    void evaluatesTrainedModelConsistently() throws Exception {
        var initial = engine.evaluate(new EngineService.EvaluateRequest(null, List.of()));
        assertThat(initial.evaluation()).isCloseTo(0.5063002081953948, org.assertj.core.data.Offset.offset(1e-9));
        assertThat(initial.features()).hasSize(11);
        assertThat(initial.bias() + initial.features().stream().mapToDouble(EngineService.FeatureValue::contribution).sum())
            .isCloseTo(initial.logit(), org.assertj.core.data.Offset.offset(1e-12));
        var moves = List.of("e2e4", "d7d5", "e4d5");
        var board = position(null, moves).board();
        var evaluation = engine.evaluate(new EngineService.EvaluateRequest(null, moves));
        assertThat(evaluation).isEqualTo(engine.evaluate(new EngineService.EvaluateRequest(board.getFen(), null)));
        assertThat(evaluation.evaluation()).isEqualTo(LogisticModel.load(MODEL).expectedScore(board));
        assertThat(evaluation.sideToMove()).isEqualTo("black");
    }

    @Test
    void returnsLegalMoveAndVariationWithRealCounters() {
        var history = List.of("e2e4", "e7e5", "g1f3");
        Position root = position(null, history);
        var report = engine.move(new EngineService.MoveRequest(null, history, "beginner"));
        assertThat(report.move()).isNotNull();
        assertThat(report.principalVariation()).startsWith(report.move());
        for (String uci : report.principalVariation()) {
            Move move = new Move(uci, root.board().getSideToMove());
            assertThat(root.board().legalMoves()).contains(move);
            assertThat(root.board().doMove(move)).isTrue();
        }
        assertThat(report.nodesSearched()).isGreaterThan(0);
        assertThat(report.positionsEvaluated()).isBetween(1L, report.nodesSearched());
        assertThat(report.searchDepth()).isBetween(1, 2);
        assertThat(report.thinkingTimeMs()).isBetween(0.0, 500.0);
    }

    @ParameterizedTest
    @ValueSource(strings = {WHITE_MATE_IN_ONE, BLACK_MATE_IN_ONE})
    void choosesMateFromEitherPerspective(String fen) {
        var report = engine.move(new EngineService.MoveRequest(fen, List.of(), "beginner"));
        assertThat(position(fen, List.of(report.move())).status()).isEqualTo("checkmate");
        assertThat(report.searchDepth()).isEqualTo(1);
    }

    @Test
    void handlesCheckmateAndStalemateWithoutReturningAMove() {
        String mate = "7k/6Q1/6K1/8/8/8/8/8 b - - 0 1";
        String stalemate = "7k/5Q2/6K1/8/8/8/8/8 b - - 0 1";
        var checkmated = engine.move(new EngineService.MoveRequest(mate, List.of(), "advanced"));
        var stalemated = engine.move(new EngineService.MoveRequest(stalemate, List.of(), "advanced"));
        assertThat(checkmated.move()).isNull();
        assertThat(checkmated.status()).isEqualTo("checkmate");
        assertThat(stalemated.move()).isNull();
        assertThat(stalemated.status()).isEqualTo("stalemate");
    }

    @Test
    void supportsEveryPromotionAndRequiresSuffix() {
        String fen = "7k/P7/8/8/8/8/8/7K w - - 0 1";
        assertThat(position(fen, List.of()).legal().stream().map(Move::toString))
            .contains("a7a8q", "a7a8r", "a7a8b", "a7a8n");
        assertThat(position(fen, List.of("a7a8n")).board().getFen()).startsWith("N6k/");
        assertThatThrownBy(() -> position(fen, List.of("a7a8"))).isInstanceOf(ApiProblem.class);
    }

    @Test
    void preservesCastlingRightsAndChecksEnPassantLegality() {
        String castle = "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1";
        assertThat(position(castle, List.of("e1g1", "e8c8")).board().getFen()).startsWith("2kr3r/").contains("R4RK1 w -");
        var movedBack = position(castle, List.of("h1h2", "a8a7", "h2h1", "a7a8"));
        assertThat(movedBack.legal().stream().map(Move::toString)).doesNotContain("e1g1").contains("e1c1");
        var captured = position(null, List.of("e2e4", "a7a6", "e4e5", "d7d5", "e5d6"));
        assertThat(captured.board().getPiece(Square.D6)).isEqualTo(Piece.WHITE_PAWN);
        assertThat(captured.board().getPiece(Square.D5)).isEqualTo(Piece.NONE);
        String pinned = "k3r3/8/8/3pP3/8/8/8/4K3 w - d6 0 2";
        assertThatThrownBy(() -> position(pinned, List.of("e5d6"))).isInstanceOf(ApiProblem.class);
    }

    @Test
    void handlesRepetitionHalfMoveClockAndInsufficientMaterial() {
        var repetition = List.of("g1f3", "g8f6", "f3g1", "f6g8", "g1f3", "g8f6", "f3g1", "f6g8");
        assertThat(engine.move(new EngineService.MoveRequest(null, repetition, "beginner")).status()).isEqualTo("threefold_repetition");
        var pinnedRepetition = List.of("d7d5", "e1f1", "a8b8", "f1e1", "b8a8", "e1f1", "a8b8", "f1e1", "b8a8");
        assertThat(position("k3r3/3p4/8/4P3/8/8/8/4K3 b - - 0 1", pinnedRepetition).status())
            .isEqualTo("threefold_repetition");
        assertThat(position("7k/8/8/8/8/8/8/R6K w - - 99 52", List.of("a1a2")).status()).isEqualTo("fifty_move_rule");
        assertThat(position("7k/8/8/8/8/8/B7/7K w - - 0 1", List.of()).status()).isEqualTo("insufficient_material");
        assertThat(position("7k/8/8/8/8/8/NN6/7K w - - 0 1", List.of()).status()).isEqualTo("playing");
    }

    @Test
    void rejectsInvalidRequestsAndBoundsBodies() throws Exception {
        mvc.perform(json("/api/engine/move", """
            {"moves":["e2e5"],"difficulty":"beginner"}
            """)).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("ILLEGAL_MOVE"));
        mvc.perform(json("/api/engine/move", """
            {"moves":[],"difficulty":"unrated"}
            """)).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_DIFFICULTY"));
        mvc.perform(json("/api/engine/evaluate", """
            {"fen":"8/8/8/8/8/8/8/8 w - - 0 1"}
            """)).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_FEN"));
        mvc.perform(json("/api/engine/evaluate", "{\"moves\":42}")).andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("INVALID_JSON"));
        mvc.perform(json("/api/engine/evaluate", " ".repeat(16_385))).andExpect(status().isPayloadTooLarge())
            .andExpect(jsonPath("$.code").value("BODY_TOO_LARGE"));
    }

    @Test
    void permitsOnlyConfiguredBrowserOrigins() throws Exception {
        mvc.perform(options("/api/engine/move").header("Origin", "http://localhost:3000")
            .header("Access-Control-Request-Method", "POST"))
            .andExpect(status().isOk()).andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:3000"));
        mvc.perform(options("/api/engine/evaluate").header("Origin", "https://botfish.vercel.app")
            .header("Access-Control-Request-Method", "POST").header("Access-Control-Request-Headers", "content-type"))
            .andExpect(status().isOk()).andExpect(header().string("Access-Control-Allow-Origin", "https://botfish.vercel.app"));
        mvc.perform(options("/api/engine/move").header("Origin", "https://elsewhere.example")
            .header("Access-Control-Request-Method", "POST")).andExpect(status().isForbidden());
    }

    @Test
    void rateLimitsEnginePostsBeforeReadingTheBody() throws Exception {
        var filter = new RequestLimits(2, new ObjectMapper());
        for (int index = 0; index < 3; index++) {
            var request = new MockHttpServletRequest("POST", "/api/engine/move");
            request.setContent("{\"moves\":[]}".getBytes(java.nio.charset.StandardCharsets.UTF_8));
            var response = new MockHttpServletResponse();
            filter.doFilter(request, response, (incoming, outgoing) ->
                ((jakarta.servlet.http.HttpServletResponse) outgoing).setStatus(204));
            if (index < 2) {
                assertThat(response.getStatus()).isEqualTo(204);
            } else {
                assertThat(response.getStatus()).isEqualTo(429);
                assertThat(response.getHeader("Retry-After")).isNotBlank();
                assertThat(response.getContentAsString()).contains("RATE_LIMIT");
            }
        }
    }

    @Test
    void boundsConcurrentSearchAndReleasesCapacityAfterBudget() throws Exception {
        var singleWorker = new EngineService(MODEL.toString(), 1);
        var barrier = new CyclicBarrier(3);
        var request = new EngineService.MoveRequest(null, List.of("e2e4"), "advanced");
        Callable<String> attempt = () -> {
            barrier.await(2, TimeUnit.SECONDS);
            try {
                var result = singleWorker.move(request);
                assertThat(result.move()).isNotBlank();
                assertThat(Duration.ofNanos(Math.round(result.thinkingTimeMs() * 1e6))).isLessThan(Duration.ofSeconds(2));
                return "completed";
            } catch (ApiProblem error) {
                return error.code;
            }
        };
        try (var executor = Executors.newFixedThreadPool(3)) {
            var responses = executor.invokeAll(List.of(attempt, attempt, attempt), 4, TimeUnit.SECONDS);
            assertThat(List.of(responses.get(0).get(), responses.get(1).get(), responses.get(2).get()))
                .containsExactlyInAnyOrder("completed", "ENGINE_BUSY", "ENGINE_BUSY");
        }
        assertThat(singleWorker.evaluate(new EngineService.EvaluateRequest(null, List.of())).status()).isEqualTo("playing");
    }

    private static Position position(String fen, List<String> moves) {
        return Position.replay(fen, moves, System.nanoTime() + TimeUnit.SECONDS.toNanos(1));
    }

    private static org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder json(String path, String json) {
        return post(path).contentType(MediaType.APPLICATION_JSON).content(json);
    }
}
