package src.pas.chess.core;

import com.github.bhlangonijr.chesslib.Board;
import com.github.bhlangonijr.chesslib.Piece;
import com.github.bhlangonijr.chesslib.Side;
import java.util.List;

public final class BoardFeatures {
    public record Feature(String name, String description) {}

    public static final List<Feature> DEFINITIONS = List.of(
        new Feature("Pawn material", "Pawn count difference weighted at 100."),
        new Feature("Knight material", "Knight count difference weighted at 310."),
        new Feature("Bishop material", "Bishop count difference weighted at 335."),
        new Feature("Rook material", "Rook count difference weighted at 510."),
        new Feature("Queen material", "Queen count difference weighted at 950."),
        new Feature("Piece placement", "Centralization, pawn advancement, minor-piece development and early queen activity."),
        new Feature("Pawn structure", "Doubled and isolated pawn penalties, plus a passed pawn bonus."),
        new Feature("Rook activity", "Open and semi-open files, plus rooks on the seventh rank."),
        new Feature("King activity & safety", "Pawn shelter and castled squares early, centralization and mating pressure late."),
        new Feature("Bishop pair", "Bonus for a side with at least two bishops."),
        new Feature("Tempo", "A small advantage for the side to move.")
    );
    public static final int NUM_FEATURES = DEFINITIONS.size();

    private BoardFeatures() {}

    private static final int[] VALUES = {100, 310, 335, 510, 950, 0};
    private static final Piece[] PIECES = Piece.values();
    
    private static final long FILE = 0x0101010101010101L;

    public static double[] features(Board board) {
        double[] scores = new double[NUM_FEATURES];
        // Estimate the game phase from the remaining pieces.
        int phase = 0;
        for (int color = 0; color < 2; color++) {
            for (int type = 1; type <= 4; type++) {
                phase += Long.bitCount(board.getBitboard(PIECES[6 * color + type]))
                    * (type == 4 ? 4 : type == 3 ? 2 : 1);
            }
        }
        double middle = Math.min(1.0, phase / 24.0);
        for (int color = 0; color < 2; color++) {
            int sign = color == 0 ? 1 : -1;
            int offset = color * 6;
            long pawns = board.getBitboard(PIECES[offset]);
            long enemyPawns = board.getBitboard(PIECES[(1-color)*6]);
            long bishops = board.getBitboard(PIECES[offset+2]);
            if (Long.bitCount(bishops) >= 2) scores[9] += sign * 35;
            // Penalize doubled and isolated pawns.
            for (int file = 0; file < 8; file++) {
                long mask = FILE << file;
                int count = Long.bitCount(pawns & mask);
                if (count > 1) scores[6] -= sign * 16 * (count-1);
                long adjacent = (file > 0 ? FILE << (file-1) : 0L)
                    | (file < 7 ? FILE << (file+1) : 0L);
                if (count > 0 && (pawns & adjacent) == 0) scores[6] -= sign * 13 * count;
            }
            // Score material and piece placement.
            for (int type = 0; type < 6; type++) {
                long bits = board.getBitboard(PIECES[offset+type]);
                if (type < 5) scores[type] += sign * VALUES[type] * Long.bitCount(bits);
                while (bits != 0) {
                    int sq = Long.numberOfTrailingZeros(bits);
                    bits &= bits - 1;
                    int rank = sq / 8, file = sq % 8;
                    int advance = color == 0 ? rank : 7-rank;
                    double center = 7 - Math.abs(file-3.5) - Math.abs(rank-3.5);
                    if (type == 0) {
                        scores[5] += sign * (3 * center + 4 * advance);
                        long lanes = FILE << file;
                        if (file > 0) lanes |= FILE << (file-1);
                        if (file < 7) lanes |= FILE << (file+1);
                        long ahead = color == 0 ? (rank == 7 ? 0 : -1L << (8*(rank+1)))
                            : (rank == 0 ? 0 : (1L << (8*rank))-1);
                        if ((lanes & ahead & enemyPawns) == 0) scores[6] += sign * (10 + 3 * advance * advance);
                    } else if (type == 1) {
                        scores[5] += sign * (9 * center - (advance == 0 ? 18 : 0));
                    } else if (type == 2) {
                        scores[5] += sign * (5 * center - (advance == 0 ? 12 : 0));
                    } else if (type == 3) {
                        long lane = FILE << file;
                        if ((lane & pawns) == 0) scores[7] += sign * ((lane & enemyPawns) == 0 ? 25 : 13);
                        if (advance == 6) scores[7] += sign * 18;
                    } else if (type == 4) {
                        scores[5] += sign * (2 * center - (advance > 2 ? 12 * middle : 0));
                    } else {
                        int shield = 0;
                        int nextRank = rank + sign;
                        if (nextRank >= 0 && nextRank < 8) {
                            for (int f = Math.max(0, file-1); f <= Math.min(7, file+1); f++) {
                                if ((pawns & (1L << (nextRank*8+f))) != 0) shield++;
                            }
                        }
                        double safety = 13 * shield - 7 * center - 8 * advance;
                        if (advance == 0 && (file == 6 || file == 2)) safety += 30;
                        scores[8] += sign * (middle * safety + (1-middle)*9*center);
                    }
                }
            }
        }
        double material = scores[0] + scores[1] + scores[2] + scores[3] + scores[4];
        // Encourage the stronger king to approach in the endgame.
        if (Math.abs(material) >= 400 && middle < 0.5) {
            int whiteKing = Long.numberOfTrailingZeros(board.getBitboard(Piece.WHITE_KING));
            int blackKing = Long.numberOfTrailingZeros(board.getBitboard(Piece.BLACK_KING));
            int target = material > 0 ? blackKing : whiteKing;
            int edge = Math.min(Math.min(target%8, 7-target%8), Math.min(target/8, 7-target/8));
            int distance = Math.max(Math.abs(whiteKing%8-blackKing%8), Math.abs(whiteKing/8-blackKing/8));
            scores[8] += Math.signum(material) * (1-middle) * (20*(3-edge) + 10*(7-distance));
        }
        scores[10] = board.getSideToMove() == Side.WHITE ? 10 : -10;
        // Scale the features for regression.
        for (int i = 0; i < scores.length; i++) scores[i] /= 400.0;
        return scores;
    }

}
