package src.pas.chess;


// SYSTEM IMPORTS
import java.util.ArrayList;
import java.util.Collection;
import java.util.Iterator;
import java.util.List;
import java.util.Random;
import java.util.function.BiFunction;

import edu.bu.pas.chess.Action;
import edu.bu.pas.chess.agents.Agent;
import edu.bu.pas.chess.agents.TimedAgent;
import edu.bu.pas.chess.training.Config;
import edu.bu.pas.chess.training.data.Dataset;
import edu.bu.pas.chess.training.data.ReplayBuffer;
import edu.bu.pas.chess.training.trainers.Trainer;
import edu.bu.pas.chess.trees.evaluators.LearnableEvaluator;
import edu.bu.pas.chess.utils.*;

import edu.bu.jmat.Matrix;



// JAVA PROJECT IMPORTS
import src.pas.chess.agents.ChessAgent;


/**
 * Represents an entity which will train a {@link LearnableEvaluator}
 */
public class CurriculumTrainer implements Trainer {

    private final Config                            config;
    private final double                            selfPlayProb;   // probability of making a self-play training game
    private ChessAgent.MyChessModel                 chessModel;

    // function pointers which, if called with the arguments (playerIdx, maxThinkingTimeInMs) will
    // produce an {@link Agent} instance. Think of these like function pointers which wrap around
    // the constructors (or construction logic) of {@link Agent} instances.
    private List<BiFunction<Integer, Long, Agent> > otherAgentCreatorFunctions;

    private int completedCycles = 0;
    private ChessAgent.MyChessModel previousModel;

    public void recordCycle() {
        completedCycles++;
    }

    private ChessAgent trainingAgent(int side, long time, ChessAgent.MyChessModel model) {
        ChessAgent agent = new ChessAgent(side, time, model);
        // Explore less as the agent gains experience.
        agent.setExploration(Math.max(0.02, 0.10 / (1 + completedCycles)));
        agent.train();
        return agent;
    }

    public CurriculumTrainer(final Config config, final double selfPlayProb,
                             final ChessAgent.MyChessModel chessModel,
                             final List<BiFunction<Integer, Long, Agent> > otherAgentCreatorFunctions)
    {
        this.config = config;
        this.selfPlayProb = selfPlayProb;
        this.chessModel = chessModel;
        this.otherAgentCreatorFunctions = new java.util.ArrayList<>(otherAgentCreatorFunctions);
        previousModel = chessModel.snapshot();
        if (!config.optimizerName().equals("sgd")) {
            throw new IllegalArgumentException("This version uses gradient descent (sgd).");
        }
    }

    // getters
    public ChessAgent.MyChessModel getMyChessModel() { return this.chessModel; }
    public double getSelfPlayProb() { return this.selfPlayProb; }
    public List<BiFunction<Integer, Long, Agent> > getOtherAgentCreatorFunctions() {
        return this.otherAgentCreatorFunctions;
    }

    @Override
    public Config getConfig() { return this.config; }

    @Override
    public LearnableEvaluator getEvaluator() { return this.chessModel; }

    @Override
    public Collection<BiFunction<Integer, Long, Agent> > getAgentCreationLibrary() {
        return this.otherAgentCreatorFunctions;
    }

    // if you want to increase the library of opponent agents your {@link ChessAgent} could play games against.
    @Override
    public void addAgentFunctionToLibrary(BiFunction<Integer, Long, Agent> function) {
        this.otherAgentCreatorFunctions.add(function);
    }

    /**
     * A method to create two instance of your {@link ChessAgent} which have shallow copies (i.e. pointers)
     * to the same {@link LearnableEvaluator}. This is ok because your {@link LearnableEvaluator} is read-only
     * while games are playing (i.e. *don't* violate this assumption). If both agents are the most recent version
     * then this should *not* be used to make any evaluation games. If you do, how will we know how to measure
     * performance (since the most recent versions are playing both sides)? If you can answer this question in a
     * satisfying manner than you can use this during evaluation games but if you can't then don't use this during
     * any evaluation games.
     *
     * <p>You could change this so that one {@link ChessAgent} contains the most recent version of your
     * {@link LearnableAgent} and another contains an older version if you want. Note that if you do so then you
     * *can* use this during evalution games but the starter code that checks for "who won" will need to change.
     *
     * @param maxThinkingTimeInMs   How long (in milliseconds) each {@link ChessAgent} gets to think per {@link Action}
     * @param cycleIdx              The current cycle index (zero-indexed). Use this if you want to make
     *                              your most recent {@link LearnableEvaluator} face off against different versions
     *                              as a function of the number of cycles.
     * @param gameInCycleIdx        The current game index (zero-indexed) within the current cycle. Use this if you
     *                              want to make your most recent {@link LearnableEvaluator} face off against different
     *                              versions as a function of the number of games.
     * @return The two {@link ChessAgent}s wrapped by {@link TimedAgent}s.
     */
    public TimedAgent[] makeSelfPlayAgents(long maxThinkingTimeInMs,
                                           long cycleIdx, long gameInCycleIdx) {
        // one needs to have the most current version of the chessModel but another could potentially use
        // an outdated one if you want. You'd have to make a scheme for chosing.

        // The <code>WHITE</code> player is playerIdx=0
        // and the <code>BLACK</code> player is playerIdx=1 (see {@link GameView})
        ChessAgent.MyChessModel opponent = previousModel;
        boolean currentWhite = gameInCycleIdx % 2 == 0;
        return new TimedAgent[]{
            new TimedAgent(trainingAgent(0, maxThinkingTimeInMs, currentWhite ? chessModel : opponent), maxThinkingTimeInMs),
            new TimedAgent(trainingAgent(1, maxThinkingTimeInMs, currentWhite ? opponent : chessModel), maxThinkingTimeInMs)
        };
    }

    /**
     * A method to create one {@link ChessAgent} and an opponent {@link Agent} for your {@link ChessAgent} to compete
     * against. Your {@link ChessAgent} should contain your most recent version of your {@link LearnableEvaluator}.
     * By default this method just picks uniformly at random from the opponent library but you can do something
     * more sophisticated if you want. You will want to vary who is <code>WHITE</code> and who is <code>BLACK</code>.
     * I did it by flipping a (fair) coin but you can do something more sophisticated if you want!
     *
     * @param maxThinkingTimeInMs   How long (in milliseconds) each {@link Agent} gets to think per {@link Action}
     * @param cycleIdx              The current cycle index (zero-indexed). Use this if you want to make
     *                              your {@link ChessAgent} face off against different opponents as a function
     *                              of the number of cycles.
     * @param gameInCycleIdx        The current game index (zero-indexed) within the current cycle. Use this if you
     *                              want to make your {@link ChessAgent} face off against different opponents as a
     *                              function of the number of games.
     * @return The two {@link Agent}s wrapped by {@link TimedAgent}s.
     */
    public TimedAgent[] makeNonSelfPlayAgents(long maxThinkingTimeInMs,
                                              long cycleIdx, long gameInCycleIdx) {
        // one of these agents has always got to be your 'ChessAgent' (which wraps your most recent 'MyChessModel')
        // Start with the random agent, then allow the full opponent library.
        int size = this.getOtherAgentCreatorFunctions().size();
        int eligible = cycleIdx >= 3 ? size : 1;
        int randIdx = new Random().nextInt(eligible);
        BiFunction<Integer, Long, Agent> oppAgentFunction = this.getOtherAgentCreatorFunctions().get(randIdx);

        // Alternate which color the learner plays.
        boolean isChessAgentWhite = (gameInCycleIdx % 2 == 0);

        // make the agent instances. The <code>WHITE</code> player is playerIdx=0
        // and the <code>BLACK</code> player is playerIdx=1 (see {@link GameView})
        Agent whiteAgent = isChessAgentWhite
            ? trainingAgent(0, maxThinkingTimeInMs, this.getMyChessModel())
            : oppAgentFunction.apply(0, maxThinkingTimeInMs);
        Agent blackAgent = isChessAgentWhite
            ? oppAgentFunction.apply(1, maxThinkingTimeInMs)
            : trainingAgent(1, maxThinkingTimeInMs, this.getMyChessModel());

        return new TimedAgent[]{new TimedAgent(whiteAgent, whiteAgent.getMaxThinkingTimeInMs()),
                                new TimedAgent(blackAgent, blackAgent.getMaxThinkingTimeInMs())};
    }

    /**
     * A method to select which agents should play in this training game. This method will return fresh instances
     * of the {@link Agent}s participating. At least one {@link Agent} must be your {@link ChessAgent}.
     *
     * @param maxThinkingTimeInMs   How much thinking time (in milliseconds) each {@link Agent} gets per {@link Action}
     * @param cycleIdx              The current cycle index (zero indexed)
     * @param gameInCycleIdx        The index of the training game within this cycle
     * @return  The {@link TimedAgent} instances wrapping the {@link Agent}s playing the game.
     */
    @Override
    public TimedAgent[] chooseAgentsForTrainingGame(long maxThinkingTimeInMs,
                                                    long cycleIdx, long gameInCycleIdx) {
        // I'm just flipping a (arbitraryily-weighted) coin to determine if its a self-play game or not
        // but you can do something more sophisticated if you want!
        
        boolean isSelfPlay = new Random().nextDouble() <= this.getSelfPlayProb();

        // call the appropriate factory method
        return isSelfPlay ? this.makeSelfPlayAgents(maxThinkingTimeInMs, cycleIdx, gameInCycleIdx)
            : this.makeNonSelfPlayAgents(maxThinkingTimeInMs, cycleIdx, gameInCycleIdx);
    }

    /**
     * A method to select which agents should play in this training game. This method will return fresh instances
     * of the {@link Agent}s participating. There is *no* self-play here so only one of the {@link Agent}s is allowed
     * to be your @{link ChessAgent}. If both are your {@link ChessAgent} then how do we calculate performance scores
     * from the outcome of that game?
     *
     * @param maxThinkingTimeInMs   How much thinking time (in milliseconds) each {@link Agent} gets per {@link Action}
     * @param cycleIdx              The current cycle index (zero indexed)
     * @param gameInCycleIdx        The index of the training game within this cycle
     * @return  The {@link TimedAgent} instances wrapping the {@link Agent}s playing the game.
     */
    @Override
    public TimedAgent[] chooseAgentsForEvalGame(long maxThinkingTimeInMs,
                                                long cycleIdx, long gameInCycleIdx) {
        int size = this.getOtherAgentCreatorFunctions().size();
        int index = (int) ((gameInCycleIdx / 2) % size);
        boolean white = gameInCycleIdx % 2 == 0;
        Agent own = new ChessAgent(white ? 0 : 1, maxThinkingTimeInMs, chessModel);
        Agent opponent = otherAgentCreatorFunctions.get(index).apply(white ? 1 : 0, maxThinkingTimeInMs);
        return new TimedAgent[]{new TimedAgent(white ? own : opponent, maxThinkingTimeInMs),
                                new TimedAgent(white ? opponent : own, maxThinkingTimeInMs)};
    }

    /**
     * A method responsible for actually updating your neural network on a {@link Dataset} built from
     * a {@link ReplayBuffer} (which was populated during the training phase of each cycle). This method is called
     * after the training phase of a cycle finishes and before the evaluation phase of a cycle begins.
     *
     * @param dataset   The supervised learning {@link Dataset} built from a {@link ReplayBuffer}.
     */
    @Override
    public void fit(final Dataset dataset) throws Exception {
        if (dataset.size() == 0) return;
        previousModel = chessModel.snapshot();
        Matrix weights = chessModel.weights();
        Matrix bias = chessModel.bias();
        for (int epoch = 0; epoch < config.numUpdates(); epoch++) {
            dataset.shuffle();
            Iterator<Pair<Matrix, Matrix>> batches = dataset.batchIterator(config.batchSize(), getEvaluator());
            while (batches.hasNext()) {
                Pair<Matrix, Matrix> batch = batches.next();
                Matrix x = batch.first();
                Matrix y = batch.second();
                Matrix prediction = chessModel.getModel().forward(x);
                int rows = x.getShape().numRows();
                int columns = x.getShape().numCols();
                double[] gradient = new double[columns];
                double biasGradient = 0.0;
                // Cross-entropy gradient for logistic regression, including draws (target 0.5).
                for (int row = 0; row < rows; row++) {
                    double error = prediction.get(row, 0) - y.get(row, 0);
                    biasGradient += error;
                    for (int col = 0; col < columns; col++) gradient[col] += error * x.get(row, col);
                }
                // Update all parameters using the average gradient.
                for (int col = 0; col < columns; col++) {
                    weights.set(col, 0, weights.get(col, 0) - config.lr() * gradient[col] / rows);
                }
                bias.set(0, 0, bias.get(0, 0) - config.lr() * biasGradient / rows);
            }
        }
    }
}
