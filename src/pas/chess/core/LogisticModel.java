package src.pas.chess.core;

import com.github.bhlangonijr.chesslib.Board;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.List;

/** Immutable parameters shared by search requests. The training library uses the same matrix file. */
public final class LogisticModel {
    private final double[] weights;
    private final double bias;

    public LogisticModel(double[] weights, double bias) {
        if (weights.length != BoardFeatures.NUM_FEATURES || !Double.isFinite(bias)
                || Arrays.stream(weights).anyMatch(value -> !Double.isFinite(value))) {
            throw new IllegalArgumentException("Expected 11 finite weights and one finite bias");
        }
        this.weights = weights.clone();
        this.bias = bias;
    }

    public static LogisticModel load(Path path) throws IOException {
        if (Files.size(path) > 4096) throw new IOException("Model file exceeds 4 KiB");
        List<String> matrices = Files.readAllLines(path);
        if (matrices.size() != 2) throw new IOException("Expected a weight matrix and a bias matrix");
        try {
            return new LogisticModel(matrix(matrices.get(0), BoardFeatures.NUM_FEATURES), matrix(matrices.get(1), 1)[0]);
        } catch (IllegalArgumentException exception) {
            throw new IOException("Invalid model parameters", exception);
        }
    }

    private static double[] matrix(String text, int rows) {
        String header = "(" + rows + ",1);" + rows + ":";
        if (!text.startsWith(header)) throw new IllegalArgumentException("Unexpected model matrix shape");
        String[] values = text.substring(header.length()).split(",", -1);
        if (values.length != rows) throw new IllegalArgumentException("Unexpected model matrix length");
        return Arrays.stream(values).mapToDouble(Double::parseDouble).toArray();
    }

    public double weight(int index) { return weights[index]; }
    public double bias() { return bias; }

    public double logit(double[] features) {
        double sum = bias;
        for (int i = 0; i < weights.length; i++) sum += weights[i] * features[i];
        return sum;
    }

    public double expectedScore(double[] features) { return 1.0 / (1.0 + Math.exp(-logit(features))); }

    public double expectedScore(Board board) { return expectedScore(BoardFeatures.features(board)); }
}
