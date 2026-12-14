package src.pas.chess.core;

import com.github.bhlangonijr.chesslib.Board;
import com.github.bhlangonijr.chesslib.Piece;
import com.github.bhlangonijr.chesslib.Side;
import com.github.bhlangonijr.chesslib.move.Move;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Predicate;

public final class ChessSearch {
    public static final int MAX_DEPTH = 16;
    public static final int CACHE_LIMIT = 60_000;

    private ChessSearch() {}

    public record Result(Move move, List<Move> principalVariation, int searchDepth,
                         long nodesSearched, long positionsEvaluated, long alphaBetaCutoffs,
                         long transpositionHits) {}

    public static Result choose(Board board, List<Move> moves, LogisticModel model, long deadline,
                                int depthLimit, Predicate<Board> insufficientMaterial) {
        return new Search(model, deadline, insufficientMaterial).choose(board, moves, Math.min(depthLimit, MAX_DEPTH));
    }

    private static class SearchTimeout extends RuntimeException {
        @Override
        public synchronized Throwable fillInStackTrace() { return this; }
    }

    // Depth-limited minimax with alpha-beta pruning and iterative deepening.
    private static class Search {
        private final LogisticModel model;
        private final long deadline;
        private final Predicate<Board> insufficientMaterial;
        private final Map<Long, Double> utilities = new HashMap<>();
        private final Map<Long, Move> bestMoves = new HashMap<>();
        private final Move[][] lines = new Move[MAX_DEPTH + 1][MAX_DEPTH];
        private final int[] lengths = new int[MAX_DEPTH + 1];
        private long nodes;
        private long positionsEvaluated;
        private long cutoffs;
        private long cacheHits;

        Search(LogisticModel model, long deadline, Predicate<Board> insufficientMaterial) {
            this.model = model;
            this.deadline = deadline;
            this.insufficientMaterial = insufficientMaterial;
        }

        private void checkTime() {
            if (Thread.currentThread().isInterrupted() || System.nanoTime() - deadline >= 0) throw new SearchTimeout();
        }

        private double utility(Board board) {
            long key = board.getIncrementalHashKey();
            Double cached = utilities.get(key);
            if (cached != null) {
                cacheHits++;
                return cached;
            }
            positionsEvaluated++;
            double result = 198.0 / (1.0 + Math.exp(-model.logit(BoardFeatures.features(board)))) - 99.0;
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
            if (preferred != null) cacheHits++;
            moves.sort((a, b) -> Integer.compare(priority(board, b, preferred), priority(board, a, preferred)));
        }

        Result choose(Board board, List<Move> moves, int depthLimit) {
            if (moves.isEmpty()) return result(null, 0, List.of());
            if (moves.size() == 1) return result(moves.get(0), 0, List.of(moves.get(0)));
            nodes++; // Count the root position once.
            order(board, moves);
            Move best = moves.get(0);
            List<Move> variation = List.of(best);
            int completedDepth = 0;
            // Only replace the choice after completing the entire depth.
            for (int depth = 1; depth <= depthLimit; depth++) {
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
                            updateLine(0, move);
                        }
                        if (max) alpha = Math.max(alpha, value);
                        else beta = Math.min(beta, value);
                    }
                    best = candidate;
                    if (bestMoves.size() < CACHE_LIMIT) bestMoves.put(board.getIncrementalHashKey(), best);
                    completedDepth = depth;
                    variation = List.copyOf(Arrays.asList(lines[0]).subList(0, lengths[0]));
                    if (max ? value >= 99.5 : value <= -99.5) break;
                } catch (SearchTimeout e) { break; }
            }
            return result(best, completedDepth, variation);
        }

        private Result result(Move move, int depth, List<Move> variation) {
            return new Result(move, variation, depth, nodes, positionsEvaluated, cutoffs, cacheHits);
        }

        private void updateLine(int ply, Move move) {
            lines[ply][0] = move;
            System.arraycopy(lines[ply + 1], 0, lines[ply], 1, lengths[ply + 1]);
            lengths[ply] = 1 + lengths[ply + 1];
        }

        private double minimax(Board board, int depth, double alpha, double beta, int ply) {
            checkTime();
            nodes++;
            lengths[ply] = 0;
            boolean max = board.getSideToMove() == Side.WHITE;
            List<Move> moves = board.legalMoves();
            // Terminal utilities take precedence over heuristic predictions.
            if (moves.isEmpty()) {
                if (!board.isKingAttacked()) return 0.0;
                return max ? -100.0 + 0.01 * ply : 100.0 - 0.01 * ply;
            }
            if (board.getHalfMoveCounter() >= 100 || insufficientMaterial.test(board) || board.isRepetition()) return 0.0;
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
                    updateLine(ply, move);
                }
                if (max) alpha = Math.max(alpha, best);
                else beta = Math.min(beta, best);
                if (alpha >= beta) {
                    cutoffs++;
                    break;
                }
            }
            // The table caches leaf utilities and the best move for ordering.
            if (bestMoves.size() < CACHE_LIMIT) bestMoves.put(board.getIncrementalHashKey(), bestMove);
            return best;
        }
    }
}
