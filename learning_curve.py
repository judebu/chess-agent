import argparse as ap
import matplotlib.pyplot as plt
import numpy as np
import os
import re                           # regular expressions


LINE_PREAMBLE = "[INFO] after cycle="


def load(path: str) -> np.ndarray:
    data: List[Tuple[int, float]] = list()

    try:
        with open(path, "r") as f:
            for line in f:
                if LINE_PREAMBLE in line.strip().rstrip():
                    # split on whitespace
                    values_str = line.strip().rstrip().replace(LINE_PREAMBLE, "").split(" ")

                    # first item in this list should be 'cycleIdx/numCycles'
                    # all other items should be performance scores
                    # choose to log 'avg(wins)'
                    cycle_idx = int(values_str[0].strip().rstrip().split("/")[0].strip().rstrip())
                    winrate = float(values_str[1].strip().rstrip().replace("avg(wins)=", "").strip().rstrip())
                    data.append([cycle_idx, winrate])
    except:
        pass

    return np.array(data)


def main() -> None:
    parser = ap.ArgumentParser()
    parser.add_argument("logfile", type=str, help="path to logfile containing eval outputs")
    args = parser.parse_args()

    if not os.path.exists(args.logfile):
        raise Exception("ERROR: logfile [%s] does not exist!" % args.logfile)

    data: np.ndarray = load(args.logfile)
    plt.plot(data[:, 0], data[:, 1])
    plt.xlabel("# cycles (zero-indexed)")
    plt.ylabel("avg eval performance (wins)")
    plt.show()


if __name__ == "__main__":
    main()

