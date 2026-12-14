import com.github.bhlangonijr.chesslib.Board;
import edu.bu.jmat.Matrix;
import edu.bu.pas.chess.GameView;
import java.nio.file.Path;
import src.pas.chess.agents.ChessAgent;
import src.pas.chess.core.LogisticModel;
import src.pas.chess.core.BoardFeatures;

/** Exercises the original course adapter and model implementation. */
public final class CheckAgent {
    public static void main(String[] args) throws Exception {
        ChessAgent agent = new ChessAgent(0, 300);
        LogisticModel webModel = LogisticModel.load(Path.of("params.model"));
        Board rules = new Board();

        for (int ply = 0; ply < 8; ply++) {
            GameView game = GameView.fromFen(rules.getFen());
            agent.setPlayerIdx(ply % 2);
            var action = agent.getAction(game);
            if (action == null || !game.getActions().contains(action) || !rules.legalMoves().contains(action.toMove())) {
                throw new AssertionError("Original agent returned an illegal move at ply " + ply);
            }
            rules.doMove(action.toMove());
            double[] features = BoardFeatures.features(rules);
            Matrix row = Matrix.zeros(1, features.length);
            for (int i = 0; i < features.length; i++) row.set(0, i, features[i]);
            double trained = agent.getMyChessModel().getModel().forward(row).item();
            if (Math.abs(trained - webModel.expectedScore(rules)) > 1e-12) {
                throw new AssertionError("Course and web model predictions differ");
            }
        }
        System.out.println("Original agent played eight legal plies; all model predictions matched.");
    }
}
