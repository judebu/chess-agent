package src.pas.chess.agents;

import edu.bu.jmat.Matrix;
import edu.bu.jnn.Model;
import edu.bu.jnn.layers.Dense;
import edu.bu.jnn.layers.Sigmoid;
import edu.bu.jnn.models.Sequential;
import edu.bu.pas.chess.Action;
import edu.bu.pas.chess.GameView;
import edu.bu.pas.chess.GenericGame;
import edu.bu.pas.chess.agents.Agent;
import edu.bu.pas.chess.trees.evaluators.LearnableEvaluator;
import edu.bu.pas.chess.trees.evaluators.rewards.RewardFunction;
import edu.bu.pas.chess.trees.evaluators.senses.SensorArray;
import com.github.bhlangonijr.chesslib.Board;
import com.github.bhlangonijr.chesslib.Piece;
import com.github.bhlangonijr.chesslib.Side;
import com.github.bhlangonijr.chesslib.move.Move;
import java.io.File;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import src.pas.chess.rewards.MyRewardFunction;
import src.pas.chess.senses.MySensorArray;

/**
 * Your agent. This wraps around a learnable evaluator as well as a tree searcher.
 */
public class ChessAgent implements Agent {
    public static class MyChessModel extends LearnableEvaluator {
        @Override
        public Model createModel() {
            // Logistic regression: one weighted sum followed by sigmoid.
            Sequential model = new Sequential();
            Dense layer = new Dense(MySensorArray.NUM_FEATURES, 1);
            for (int i = 0; i < MySensorArray.NUM_FEATURES; i++) {
                layer.getWeight().getValue().set(i, 0, 1.0);
            }
            layer.getBias().getValue().set(0, 0, 0.0);
            model.add(layer);
            model.add(new Sigmoid());
            return model;
        }

        @Override
        public EvalType getEvalType() { return EvalType.UTILITY; }

        @Override
        public SensorArray createSensorArray() { return new MySensorArray(); }

        @Override
        public RewardFunction<Action> createRewardFunction() { return new MyRewardFunction(); }

        @Override
        public Matrix getFeatureVector(GenericGame game, Action action) throws Exception {
            return getSensorArray().getSensorValues(game, action);
        }

        @Override
        public Matrix getGroundTruth(Integer winner) {
            return Matrix.full(1, 1, getRewardFunction().getStateReward(winner));
        }

        @Override
        public double getPlayerPerspective(Matrix prediction, int player) throws Exception {
            double utility = 198.0 * prediction.item() - 99.0;
            return player == 0 ? utility : -utility;
        }

        public Matrix weights() { return getModel().getParameters().get(0).getValue(); }
        public Matrix bias() { return getModel().getParameters().get(1).getValue(); }

        public MyChessModel snapshot() {
            MyChessModel copy = new MyChessModel();
            for (int i = 0; i < MySensorArray.NUM_FEATURES; i++) {
                copy.weights().set(i, 0, weights().get(i, 0));
            }
            copy.bias().set(0, 0, bias().get(0, 0));
            return copy;
        }
    }

    private int playerIdx;
    private final long maxThinkingTimeInMs;
    private final MyChessModel model;
    private final Random random = new Random();
    private boolean training;
    private double exploration = 0.10;

    public ChessAgent(int playerIdx, long maxThinkingTimeInMs) {
        this(playerIdx, maxThinkingTimeInMs, new MyChessModel());
        if (new File("params.model").isFile()) {
            try { model.loadModel("params.model"); }
            catch (Exception e) { throw new IllegalStateException("Cannot load params.model", e); }
        }
    }

    public ChessAgent(int playerIdx, long maxThinkingTimeInMs, MyChessModel model) {
        this.playerIdx = playerIdx;
        this.maxThinkingTimeInMs = maxThinkingTimeInMs;
        this.model = model;
    }

    public MyChessModel getMyChessModel() { return model; }
    public int getPlayerIdx() { return playerIdx; }
    public void setPlayerIdx(int playerIdx) { this.playerIdx = playerIdx; }
    public long getMaxThinkingTimeInMs() { return maxThinkingTimeInMs; }
    public void setExploration(double value) { exploration = value; }
    public void train() { training = true; }
    public void evaluate() { training = false; }

    @Override
    public Action getAction(GameView game) throws Exception {
        long start = System.nanoTime();
        List<Action> actions = new ArrayList<>(game.getActions());
        if (actions.isEmpty()) return null;
        if (actions.size() == 1) return actions.get(0);

        // Epsilon-greedy exploration during training only.
        if (training && random.nextDouble() < exploration) {
            return actions.get(random.nextInt(actions.size()));
        }
        Board board = new Board();
        board.loadFromFen(game.toFen());
        board.setEnableEvents(false);
        long budget = Math.max(1L, Math.min((long)(maxThinkingTimeInMs * 0.72), maxThinkingTimeInMs - 25));
        Search search = new Search(model, start + budget * 1_000_000L);
        List<Move> moves = new ArrayList<>();
        for (Action action : actions) moves.add(action.toMove());
        Move best = search.choose(board, moves);
        for (Action action : actions) if (action.toMove().equals(best)) return action;
        return actions.get(0);
    }

    private static class SearchTimeout extends RuntimeException {
        @Override
        public synchronized Throwable fillInStackTrace() { return this; }
    }

    // Depth-limited minimax with alpha-beta pruning and iterative deepening.
    private static class Search {
        private final double[] weights = new double[MySensorArray.NUM_FEATURES];
        private final double bias;
        private final long deadline;
        private final Map<Long, Double> utilities = new HashMap<>();
        private final Map<Long, Move> bestMoves = new HashMap<>();
        private static final int CACHE_LIMIT = 60000;

        Search(MyChessModel model, long deadline) {
            for (int i = 0; i < weights.length; i++) weights[i] = model.weights().get(i, 0);
            bias = model.bias().get(0, 0);
            this.deadline = deadline;
        }

        private void checkTime() {
            if (Thread.currentThread().isInterrupted() || System.nanoTime() >= deadline) throw new SearchTimeout();
        }

        private double utility(Board board) {
            long key = board.getIncrementalHashKey();
            Double cached = utilities.get(key);
            if (cached != null) return cached;
            double[] features = MySensorArray.features(board);
            double sum = bias;
            for (int i = 0; i < weights.length; i++) sum += weights[i] * features[i];
            // Same logistic regression prediction as the training model.
            double result = 198.0 / (1.0 + Math.exp(-sum)) - 99.0;
            if (utilities.size() < CACHE_LIMIT) utilities.put(key, result);
            return result;
        }

        private int pieceValue(Piece piece) {
            if (piece == Piece.NONE) return 0;
            return switch (piece.getPieceType()) {
                case PAWN -> 100;
                case KNIGHT, BISHOP -> 320;
                case ROOK -> 500;
                case QUEEN -> 900;
                case KING -> 20000;
                default -> 0;
            };
        }

        // Examine promising moves first to improve alpha-beta pruning.
        private int priority(Board board, Move move, Move preferred) {
            if (move.equals(preferred)) return 1000000;
            int victim = pieceValue(board.getPiece(move.getTo()));
            int attacker = pieceValue(board.getPiece(move.getFrom()));
            if (victim == 0 && attacker == 100 && move.getTo() == board.getEnPassant()) victim = 100;
            int promotion = pieceValue(move.getPromotion());
            if (victim > 0 || promotion > 0) return 20000 + 10 * victim - attacker + 10 * promotion;
            int to = move.getTo().ordinal();
            int from = move.getFrom().ordinal();
            return Math.abs(from % 8 * 2 - 7) + Math.abs(from / 8 * 2 - 7)
                 - Math.abs(to % 8 * 2 - 7) - Math.abs(to / 8 * 2 - 7);
        }

        private void order(Board board, List<Move> moves) {
            Move preferred = bestMoves.get(board.getIncrementalHashKey());
            moves.sort((a, b) -> Integer.compare(priority(board, b, preferred), priority(board, a, preferred)));
        }

        Move choose(Board board, List<Move> moves) {
            order(board, moves);
            Move best = moves.get(0);
            // Only replace the choice after completing the entire depth.
            for (int depth = 1; depth <= 16; depth++) {
                try {
                    checkTime();
                    boolean max = board.getSideToMove() == Side.WHITE;
                    double value = max ? -Double.MAX_VALUE : Double.MAX_VALUE;
                    double alpha = -Double.MAX_VALUE, beta = Double.MAX_VALUE;
                    Move candidate = best;
                    order(board, moves);
                    for (Move move : moves) {
                        checkTime();
                        if (!board.doMove(move)) continue;
                        double score;
                        try { score = minimax(board, depth - 1, alpha, beta, 1); }
                        finally { board.undoMove(); }
                        if (max ? score > value : score < value) {
                            value = score;
                            candidate = move;
                        }
                        if (max) alpha = Math.max(alpha, value);
                        else beta = Math.min(beta, value);
                    }
                    best = candidate;
                    bestMoves.put(board.getIncrementalHashKey(), best);
                    if (max ? value >= 99.5 : value <= -99.5) break;
                } catch (SearchTimeout e) { break; }
            }
            return best;
        }

        private double minimax(Board board, int depth, double alpha, double beta, int ply) {
            checkTime();
            boolean max = board.getSideToMove() == Side.WHITE;
            List<Move> moves = board.legalMoves();
            // Terminal utilities take precedence over heuristic predictions.
            if (moves.isEmpty()) {
                if (!board.isKingAttacked()) return 0.0;
                return max ? -100.0 + 0.01 * ply : 100.0 - 0.01 * ply;
            }
            if (board.getHalfMoveCounter() >= 100 || board.isInsufficientMaterial() || board.isRepetition()) return 0.0;
            if (depth == 0) return utility(board);
            order(board, moves);
            double best = max ? -Double.MAX_VALUE : Double.MAX_VALUE;
            Move bestMove = moves.get(0);
            for (Move move : moves) {
                checkTime();
                if (!board.doMove(move)) continue;
                double score;
                try { score = minimax(board, depth - 1, alpha, beta, ply + 1); }
                finally { board.undoMove(); }
                if (max ? score > best : score < best) {
                    best = score;
                    bestMove = move;
                }
                if (max) alpha = Math.max(alpha, best);
                else beta = Math.min(beta, best);
                if (alpha >= beta) break;
            }
            // The table caches leaf utilities and the best move for ordering.
            if (bestMoves.size() < CACHE_LIMIT) bestMoves.put(board.getIncrementalHashKey(), bestMove);
            return best;
        }
    }
}
