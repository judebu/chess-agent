package chess.web;

import com.github.bhlangonijr.chesslib.Board;
import com.github.bhlangonijr.chesslib.Piece;
import com.github.bhlangonijr.chesslib.Side;
import com.github.bhlangonijr.chesslib.Square;
import com.github.bhlangonijr.chesslib.move.Move;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

record Position(Board board, List<Move> legal, String status) {
    private static final int MAX_PLIES = 1200;
    private static final long LIGHT = 0x55AA55AA55AA55AAL;
    private static final Pattern FEN = Pattern.compile(
        "[prnbqkPRNBQK1-8/]+ [wb] (?:-|K?Q?k?q?) (?:-|[a-h][36]) [0-9]{1,6} [1-9][0-9]{0,5}");
    private static final Pattern UCI = Pattern.compile("[a-h][1-8][a-h][1-8][qrbn]?");

    static Position replay(String fen, List<String> history, long deadline) {
        Board board = new Board();
        board.setEnableEvents(false);
        if (fen != null) loadFen(board, fen);
        List<Move> legal = board.legalMoves();
        String status = status(board, legal);
        if (history == null || history.size() > MAX_PLIES) {
            throw ApiProblem.bad("INVALID_HISTORY", "Provide a moves array with at most " + MAX_PLIES + " plies.");
        }
        for (int ply = 0; ply < history.size(); ply++) {
            if (Thread.currentThread().isInterrupted() || System.nanoTime() - deadline >= 0) {
                throw ApiProblem.timeout();
            }
            if (!status.equals("playing")) {
                throw ApiProblem.bad("INVALID_HISTORY", "The game ended before ply " + (ply + 1) + ".");
            }
            String uci = history.get(ply);
            Move move = uci == null || !UCI.matcher(uci).matches() ? null : new Move(uci, board.getSideToMove());
            if (move == null || !legal.contains(move) || !board.doMove(move)) {
                throw ApiProblem.bad("ILLEGAL_MOVE", "Invalid UCI move at ply " + (ply + 1) + ".");
            }
            legal = board.legalMoves();
            status = status(board, legal);
        }
        return new Position(board, legal, status);
    }

    private static void loadFen(Board board, String fen) {
        if (fen.length() > 110 || !FEN.matcher(fen).matches()) invalidFen();
        String[] fields = fen.split(" ");
        String[] ranks = fields[0].split("/", -1);
        if (ranks.length != 8) invalidFen();
        for (String rank : ranks) {
            int width = 0;
            boolean previousDigit = false;
            for (char symbol : rank.toCharArray()) {
                boolean digit = Character.isDigit(symbol);
                if (digit && previousDigit) invalidFen();
                width += digit ? symbol - '0' : 1;
                previousDigit = digit;
            }
            if (width != 8) invalidFen();
        }
        if (fields[2].isEmpty()) invalidFen();

        try {
            board.loadFromFen(fen);
        } catch (IllegalArgumentException | IndexOutOfBoundsException error) {
            invalidFen();
        }
        long whitePawns = board.getBitboard(Piece.WHITE_PAWN);
        long blackPawns = board.getBitboard(Piece.BLACK_PAWN);
        if (Long.bitCount(board.getBitboard(Piece.WHITE_KING)) != 1
                || Long.bitCount(board.getBitboard(Piece.BLACK_KING)) != 1
                || Long.bitCount(board.getBitboard(Side.WHITE)) > 16
                || Long.bitCount(board.getBitboard(Side.BLACK)) > 16
                || Long.bitCount(whitePawns) > 8 || Long.bitCount(blackPawns) > 8
                || ((whitePawns | blackPawns) & 0xFF000000000000FFL) != 0) invalidFen();

        Side turn = board.getSideToMove();
        if (board.squareAttackedBy(board.getKingSquare(turn.flip()), turn) != 0) invalidFen();
        String castling = fields[2];
        requireCastlingPieces(board, castling, 'K', Square.E1, Square.H1, Piece.WHITE_KING, Piece.WHITE_ROOK);
        requireCastlingPieces(board, castling, 'Q', Square.E1, Square.A1, Piece.WHITE_KING, Piece.WHITE_ROOK);
        requireCastlingPieces(board, castling, 'k', Square.E8, Square.H8, Piece.BLACK_KING, Piece.BLACK_ROOK);
        requireCastlingPieces(board, castling, 'q', Square.E8, Square.A8, Piece.BLACK_KING, Piece.BLACK_ROOK);
        if (!fields[3].equals("-")) {
            boolean white = turn == Side.WHITE;
            char file = fields[3].toUpperCase(Locale.ROOT).charAt(0);
            if (fields[3].charAt(1) != (white ? '6' : '3') || board.getHalfMoveCounter() != 0
                || board.getPiece(Square.valueOf(fields[3].toUpperCase(Locale.ROOT))) != Piece.NONE
                || board.getPiece(Square.valueOf("" + file + (white ? '5' : '4'))) != (white ? Piece.BLACK_PAWN : Piece.WHITE_PAWN)
                || board.getPiece(Square.valueOf("" + file + (white ? '7' : '2'))) != Piece.NONE) invalidFen();
        }
    }

    private static void requireCastlingPieces(Board board, String rights, char right, Square kingSquare,
                                               Square rookSquare, Piece king, Piece rook) {
        if (rights.indexOf(right) >= 0
            && (board.getPiece(kingSquare) != king || board.getPiece(rookSquare) != rook)) invalidFen();
    }

    private static void invalidFen() {
        throw ApiProblem.bad("INVALID_FEN", "Provide a valid six-field FEN with consistent pieces, turn and rights.");
    }

    private static String status(Board board, List<Move> legal) {
        if (legal.isEmpty()) return board.isKingAttacked() ? "checkmate" : "stalemate";
        if (insufficientMaterial(board)) return "insufficient_material";
        if (board.isRepetition()) return "threefold_repetition";
        if (board.getHalfMoveCounter() >= 100) return "fifty_move_rule";
        return "playing";
    }

    // Match chess.js: two knights, or a knight on each side, can still produce a legal mate.
    static boolean insufficientMaterial(Board board) {
        long occupied = board.getBitboard();
        long kings = board.getBitboard(Piece.WHITE_KING) | board.getBitboard(Piece.BLACK_KING);
        long knights = board.getBitboard(Piece.WHITE_KNIGHT) | board.getBitboard(Piece.BLACK_KNIGHT);
        long bishops = board.getBitboard(Piece.WHITE_BISHOP) | board.getBitboard(Piece.BLACK_BISHOP);
        long others = occupied & ~kings;
        return others == 0
            || ((others & ~(knights | bishops)) == 0 && Long.bitCount(others) == 1)
            || (others == bishops && ((bishops & LIGHT) == 0 || (bishops & ~LIGHT) == 0));
    }
}
