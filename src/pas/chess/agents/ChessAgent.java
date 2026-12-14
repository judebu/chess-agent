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
import com.github.bhlangonijr.chesslib.move.Move;
import java.io.File;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;
import src.pas.chess.core.LogisticModel;
import src.pas.chess.core.ChessSearch;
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
        List<Move> moves = new ArrayList<>();
        for (Action action : actions) moves.add(action.toMove());
        double[] weights = new double[MySensorArray.NUM_FEATURES];
        for (int i = 0; i < weights.length; i++) weights[i] = model.weights().get(i, 0);
        LogisticModel parameters = new LogisticModel(weights, model.bias().get(0, 0));
        Move best = ChessSearch.choose(board, moves, parameters, start + budget * 1_000_000L,
            ChessSearch.MAX_DEPTH, Board::isInsufficientMaterial).move();
        for (Action action : actions) if (action.toMove().equals(best)) return action;
        return actions.get(0);
    }
}
