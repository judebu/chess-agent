#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p .check_build
javac -cp './lib/*:.' -d .check_build @chess.srcs tools/CheckAgent.java
java -XX:ActiveProcessorCount=2 -Xmx1g -cp './lib/*:.check_build' CheckAgent "$@"
