package chess.web;

import com.github.bhlangonijr.chesslib.Board;
import com.github.bhlangonijr.chesslib.move.Move;
import java.io.IOException;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import src.pas.chess.core.BoardFeatures;
import src.pas.chess.core.ChessSearch;
import src.pas.chess.core.LogisticModel;

@Service
final class EngineService {
    private static final Logger log = LoggerFactory.getLogger(EngineService.class);
    private final LogisticModel model;
    private final Semaphore slots;

    EngineService(@Value("${chess.model-path}") String modelPath,
                  @Value("${chess.concurrent-requests}") int concurrency) throws IOException {
        if (concurrency < 1 || concurrency > 8) throw new IllegalArgumentException("Engine concurrency must be 1–8");
        model = LogisticModel.load(Path.of(modelPath));
        slots = new Semaphore(concurrency);
        log.atInfo().addKeyValue("parameters", BoardFeatures.NUM_FEATURES + 1).log("Loaded trained chess model");
    }

    enum Difficulty {
        BEGINNER("beginner", 150, 2),
        INTERMEDIATE("intermediate", 500, 4),
        ADVANCED("advanced", 1500, 8),
        EXPERT("expert", 4000, ChessSearch.MAX_DEPTH);

        final String id;
        final int milliseconds;
        final int maxDepth;

        Difficulty(String id, int milliseconds, int maxDepth) {
            this.id = id;
            this.milliseconds = milliseconds;
            this.maxDepth = maxDepth;
        }

        static Difficulty from(String id) {
            return Arrays.stream(values()).filter(difficulty -> difficulty.id.equals(id)).findFirst()
                .orElseThrow(() -> ApiProblem.bad("INVALID_DIFFICULTY", "Choose beginner, intermediate, advanced or expert."));
        }
    }

    record MoveRequest(String fen, List<String> moves, String difficulty) {}
    record EvaluateRequest(String fen, List<String> moves) {}
    record FeatureValue(String name, double value, double weight, double contribution) {}
    record FeatureInfo(String name, String description, double weight) {}
    record DifficultyInfo(String name, int thinkingTimeLimitMs, int maxDepth) {}
    record Evaluation(double evaluation, String status, String sideToMove, double bias, double logit,
                      List<FeatureValue> features) {}
    record MoveResponse(String move, double evaluation, String status, int searchDepth, long nodesSearched,
                        long positionsEvaluated, double thinkingTimeMs, long nodesPerSecond, long alphaBetaCutoffs,
                        long transpositionHits, List<String> principalVariation) {}
    record Info(String name, String model, int featureCount, int parameterCount, double bias,
                List<FeatureInfo> features, List<String> search, List<String> training, List<DifficultyInfo> difficulties) {}

    Evaluation evaluate(EvaluateRequest request) {
        enter();
        try {
            List<String> moves = request.moves() == null && request.fen() != null ? List.of() : request.moves();
            Position position = Position.replay(request.fen(), moves, System.nanoTime() + TimeUnit.SECONDS.toNanos(1));
            Board board = position.board();
            double[] values = BoardFeatures.features(board);
            List<FeatureValue> features = new ArrayList<>(values.length);
            for (int i = 0; i < values.length; i++) {
                features.add(new FeatureValue(BoardFeatures.DEFINITIONS.get(i).name(), values[i], model.weight(i),
                    values[i] * model.weight(i)));
            }
            return new Evaluation(model.expectedScore(values), position.status(),
                board.getSideToMove().name().toLowerCase(java.util.Locale.ROOT), model.bias(), model.logit(values), features);
        } finally {
            slots.release();
        }
    }

    MoveResponse move(MoveRequest request) {
        Difficulty difficulty = Difficulty.from(request.difficulty());
        enter();
        try {
            long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
            Position position = Position.replay(request.fen(), request.moves(), deadline - TimeUnit.SECONDS.toNanos(4));
            Board board = position.board();
            double evaluation = model.expectedScore(board);
            if (!position.status().equals("playing")) {
                return new MoveResponse(null, evaluation, position.status(), 0, 0, 0, 0, 0, 0, 0, List.of());
            }
            long start = System.nanoTime();
            ChessSearch.Result result = ChessSearch.choose(board, new ArrayList<>(position.legal()), model,
                Math.min(deadline, start + TimeUnit.MILLISECONDS.toNanos(difficulty.milliseconds)),
                difficulty.maxDepth, Position::insufficientMaterial);
            long elapsed = System.nanoTime() - start;
            if (Thread.currentThread().isInterrupted() || System.nanoTime() - deadline >= 0) throw ApiProblem.timeout();
            if (!position.legal().contains(result.move())) throw new IllegalStateException("Search returned an illegal move");
            long nps = Math.round(result.nodesSearched() * 1e9 / Math.max(1, elapsed));
            log.atDebug().addKeyValue("depth", result.searchDepth()).addKeyValue("nodes", result.nodesSearched())
                .addKeyValue("elapsedMs", elapsed / 1e6).log("Completed engine search");
            return new MoveResponse(result.move().toString(), evaluation, position.status(), result.searchDepth(),
                result.nodesSearched(), result.positionsEvaluated(), elapsed / 1e6, nps, result.alphaBetaCutoffs(),
                result.transpositionHits(), result.principalVariation().stream().map(Move::toString).toList());
        } finally {
            slots.release();
        }
    }

    Info info() {
        List<FeatureInfo> features = new ArrayList<>();
        for (var feature : BoardFeatures.DEFINITIONS) {
            features.add(new FeatureInfo(feature.name(), feature.description(), model.weight(features.size())));
        }
        return new Info("Chess AI", "Logistic regression · dense 11→1 with sigmoid", features.size(),
            features.size() + 1, model.bias(), features,
            List.of("Minimax", "Alpha-beta pruning", "Iterative deepening", "Move ordering", "Transposition caches"),
            List.of("Parallel self-play and opponent games", "Epsilon-greedy exploration", "Replay buffer",
                "Outcome targets", "Mini-batch gradient descent", "Curriculum opponents"),
            Arrays.stream(Difficulty.values()).map(d -> new DifficultyInfo(d.id, d.milliseconds, d.maxDepth)).toList());
    }

    private void enter() {
        if (!slots.tryAcquire()) {
            throw new ApiProblem(HttpStatus.SERVICE_UNAVAILABLE, "ENGINE_BUSY", "The engine is busy. Try again in a few seconds.");
        }
    }
}
