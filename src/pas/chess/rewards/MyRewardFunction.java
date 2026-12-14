package src.pas.chess.rewards;

import edu.bu.pas.chess.Action;
import edu.bu.pas.chess.trees.evaluators.rewards.RewardFunction;

public class MyRewardFunction extends RewardFunction<Action> {
    public double getLowerBound() { return 0.0; }
    public double getUpperBound() { return 1.0; }

    @Override
    public double getStateReward(final Integer winningPlayerIdx) {
        // All rewards use White's perspective.
        if (winningPlayerIdx == null) return 0.5;
        return winningPlayerIdx == 0 ? 1.0 : 0.0;
    }
}
