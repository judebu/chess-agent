#!/bin/bash
#$ -cwd
#$ -V
#$ -l h_rt=12:00:00
#$ -pe omp 8
#$ -j y

set -eo pipefail
module load java/21.0.4
set -u

mkdir -p "params/r1_${JOB_ID}" logs
javac -cp './lib/*:.' @chess.srcs

java -XX:ActiveProcessorCount=4 \
  -XX:ParallelGCThreads=2 \
  -XX:ConcGCThreads=1 \
  -Xmx3g \
  -cp './lib/*:.' \
  src.pas.chess.ParallelTrain \
  -i "${CHESS_TRAINING_INPUT:-params.model}" \
  -x 6 -t 8 -v 10 \
  -mT 2000 -j 2 -p 0.5 \
  -mX 16000 -b 1 -bs 128 \
  -d sgd -n 0.000001 \
  -o "params/r1_${JOB_ID}/qFunction" \
  2>&1 | tee "logs/r1_${JOB_ID}.log"
