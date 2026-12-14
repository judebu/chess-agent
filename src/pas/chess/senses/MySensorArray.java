package src.pas.chess.senses;

import edu.bu.jmat.Matrix;
import edu.bu.pas.chess.Action;
import edu.bu.pas.chess.GameView;
import edu.bu.pas.chess.GenericGame;
import edu.bu.pas.chess.trees.evaluators.senses.SensorArray;
import com.github.bhlangonijr.chesslib.Board;
import src.pas.chess.core.BoardFeatures;

/**
 * A suite of sensors to convert a {@link GameView} into a feature vector (must be a row-vector).
 */
public class MySensorArray extends SensorArray {
    public static final int NUM_FEATURES = BoardFeatures.NUM_FEATURES;

    // Measure the state reached by taking the action.
    @Override
    public Matrix getSensorValues(final GenericGame state, final Action action) throws Exception {
        GameView next = (GameView) state.getImmutableInstance().apply(action);
        Board board = new Board();
        board.loadFromFen(next.toFen());
        double[] values = features(board);
        Matrix result = Matrix.zeros(1, NUM_FEATURES);
        for (int i = 0; i < values.length; i++) result.set(0, i, values[i]);
        return result;
    }

    public static double[] features(Board board) { return BoardFeatures.features(board); }
}
