# Chess AI

Play chess against a Java engine that uses a model trained through self-play. The web app runs the repository’s original evaluator and minimax search with the checked-in [trained parameters](params.model). Play as White, Black, or a random side, choose a search budget, inspect previous positions, and export a game as PGN or a position as FEN.

![Chess AI after three turns against the Java engine](docs/screenshots/play.png)

[How It Works screenshot](docs/screenshots/how-it-works.png) · [Third-party notices](frontend/public/third-party-notices.txt)

## How it works

The evaluator extracts 11 features from chesslib bitboards. Five measure material by piece type. The other six cover piece placement, pawn structure, rook activity, king activity and safety, the bishop pair, and tempo. The model’s 11 weights and bias produce a weighted sum which a sigmoid maps to White’s expected game score. Training assigns targets of 1 to White wins, 0.5 to draws, and 0 to White losses. The percentage is a static estimate of that game score. Estimating win probability would require separate calibration.

The original search uses iterative deepening over minimax with alpha-beta pruning. It prioritizes the previous best move, captures, promotions, and moves toward the center. It caches leaf utilities and preferred ordering moves separately by position hash. Search uses terminal utilities for mates and draws. It reports a principal variation from the last fully searched depth and includes work from any partial iteration in its counters.

The training pipeline collects games in parallel, pairs current and previous model snapshots in self-play, and alternates colors. The opponent curriculum starts with a random agent and adds an untrained search baseline from the fourth cycle. Epsilon-greedy exploration decays by cycle. The trainer samples a replay buffer, updates the weights with mini-batch gradient descent on cross-entropy, writes a checkpoint, and optionally evaluates against fixed opponents. This checkout contains a trained model and the plotting script for training logs. Historical training logs were unavailable.

```mermaid
flowchart LR
  Browser["Next.js · React · chess.js"] -->|UCI history| API["Java 21 · Spring Boot REST"]
  API -->|Validated board| Search["ChessSearch · minimax"]
  Search -->|Board features| Model["Logistic model · params.model"]
  API -->|UCI move, evaluation, statistics| Browser
```

The browser keeps game state. The API replays each request from the starting position using the supplied history, so castling rights, en passant rights, the half-move clock, and repetition counts survive between requests. The model loads and validates at startup. Request-local boards and caches allow concurrent games without shared mutable game state.

The interface uses TypeScript, Tailwind CSS, Geist, react-chessboard, Lucide, and Framer Motion. The analysis panel shows live feature values, learned weights and signed contributions. The technical overview includes an interactive alpha-beta tree.

## Local development

Requires Java 21, Maven 3.9+, and Node.js 22 with npm. From the repository root, start the API in one terminal.

```bash
cd backend
mvn spring-boot:run
```

Start the browser app in another terminal.

```bash
cd frontend
npm ci
npm run dev
```

Open [the play page](http://localhost:3000) and [the API health check](http://localhost:8080/api/health). For local overrides, put frontend settings from [.env.example](.env.example) in `frontend/.env.local` and export backend settings before starting Spring Boot.

### Docker Compose

```bash
docker compose up --build
```

The frontend is available on port 3000 and the API on port 8080. Compose can read overrides from a root `.env` file. Rebuild the frontend image when changing any `NEXT_PUBLIC_*` variable. The Java image builds from the repository root, copies only the shared engine code, the permitted chesslib JAR, and the trained model, and runs as a non-root user.

### Original training workflow

The existing Java sources and `chess.srcs` manifest keep their original paths. Compile and run the course adapter from the repository root.

```bash
bash check_agent.sh

training_dir="$(mktemp -d)"
javac -cp './lib/*:.' -d "$training_dir" @chess.srcs
java -cp "./lib/*:$training_dir" src.pas.chess.ParallelTrain \
  -i params.model -o "$training_dir/checkpoint" -x 1 -t 2 -v 0 \
  -j 2 -mT 150 -p 1.0 -d sgd
```

The original `train.sh` is for an SGE cluster with a Java 21 module. Set `CHESS_TRAINING_INPUT` there to resume from a different checkpoint. The application continues to serve `params.model` until you explicitly select another compatible model.

## REST API

Send JSON for POST requests. Moves use UCI notation, including a lowercase promotion suffix such as `a7a8n`. If supplied, `fen` is the **starting** FEN before any of the listed moves. The standard starting position is the default. Send full history from that starting position to detect repetitions.

| Method | Endpoint | Request and result |
| --- | --- | --- |
| GET | `/api/health` | Returns `status: ok` and `modelLoaded: true` after startup |
| GET | `/api/engine/info` | Architecture, feature descriptions and weights, bias, search methods, training methods, and difficulty limits |
| POST | `/api/engine/move` | Accepts `moves`, `difficulty`, and optional `fen`. Returns a legal `move`, search statistics, and `principalVariation`. Terminal positions return a null move and a game status |
| POST | `/api/engine/evaluate` | Accepts `moves` and optional `fen`, or a standalone `fen`. Returns the White expected score, side to move, game status, bias, logit, and feature contributions |

```bash
curl -sS http://localhost:8080/api/engine/move \
  -H 'Content-Type: application/json' \
  -d '{"moves":["e2e4","e7e5","g1f3"],"difficulty":"advanced"}'
```

Both POST endpoints return `evaluation` for the supplied position. The app requests a fresh evaluation after each move. Search reports `searchDepth`, `nodesSearched`, `positionsEvaluated`, `thinkingTimeMs`, `nodesPerSecond`, `alphaBetaCutoffs`, and `transpositionHits`. Depth counts plies. Positions evaluated are leaf scores computed on cache misses. Transposition hits include leaf-score and move-ordering lookups. A forced move can return with depth and node counters at zero.

The API returns a JSON `code` and `message` for validation errors (400), oversized requests (413), rate limits (429), search failures (500), saturation (503), and deadlines (504). A missing or malformed model fails startup. Tomcat caps worker threads and connections, and the application bounds POST bodies to 16 KiB, histories to 1,200 plies, and each search cache to 60,000 entries. The search checks its deadline and thread interruption during traversal, returning the last completed iteration or a legal fallback if time expires before depth one. The limit covers engine processing. The browser has its own 18-second request timeout and can retry after a network failure.

| Setting | Default | Purpose |
| --- | --- | --- |
| `CHESS_MODEL_PATH` | `../params.model` from `backend/` | Reading the checkpoint at startup. The Docker image sets `/app/model/params.model` |
| `CHESS_ALLOWED_ORIGINS` | Local port 3000 on localhost and 127.0.0.1 | Exact comma-separated browser origins |
| `CHESS_CONCURRENT_REQUESTS` | 2 | Maximum concurrent evaluations and searches per instance, with immediate rejection when full |
| `CHESS_REQUESTS_PER_MINUTE` | 90 | Per-peer limit for engine POST requests |
| `PORT` | 8080 | HTTP listen port |

## Local search measurements

These are measured in-process search times on an Apple Silicon Mac using Java 21, with five warm requests per level after one warmup request. All samples used `e2e4 e7e5 g1f3`. Search times and depth depend on the position, hardware, and load. The same depth completed at Advanced and Expert on this position, although Expert visited more nodes in its unfinished next iteration in the median sample.

| Difficulty | Time cap | Depth cap | Median elapsed | Median nodes | Completed depth |
| --- | ---: | ---: | ---: | ---: | ---: |
| Beginner | 150 ms | 2 | 2.9 ms | 114 | 2 |
| Intermediate | 500 ms | 4 | 37.7 ms | 6,219 | 4 |
| Advanced | 1,500 ms | 8 | 1,500.1 ms | 401,450 | 6 |
| Expert | 4,000 ms | 16 | 4,000.0 ms | 1,212,276 | 6 |

The caps are cooperative. A request can finish slightly after its budget while the engine unwinds the search. Difficulty labels have no Elo estimate.

## Testing and CI

```bash
bash check_agent.sh
mvn -B -ntp -f backend/pom.xml verify

cd frontend
npm ci
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Playwright starts the packaged Java service and the production Next.js build. The desktop test plays three human turns against the real backend, including drag and drop, then checks analysis, history, undo, board orientation, and resignation. The mobile project checks touch gameplay and viewport fit. Unit and integration tests exercise requests, chess rules, model consistency, request bounds, and stale replies. GitHub Actions runs these checks with Java 21 and Node.js 22, then builds and smoke-tests the Compose services. Local verification passed 13 Java tests, 10 frontend tests, and three browser tests, plus the original-adapter check and a two-game parallel training smoke test.

## Deploy

Keep the source repository private until its redistribution permissions are resolved. Vercel and Railway can build from an authorized private GitHub repository while the application itself is publicly accessible.

1. **Railway** — Create a service from the GitHub repository and use the repository root as the service’s source directory. Set `RAILWAY_DOCKERFILE_PATH=/backend/Dockerfile` and the health check path to `/api/health`. Generate a public HTTPS domain under **Networking** and confirm that `/api/health` responds. Spring Boot listens on Railway’s assigned `PORT`. [Railway Dockerfile configuration](https://docs.railway.com/builds/dockerfiles) · [Railway health checks](https://docs.railway.com/deployments/healthchecks)
2. **Vercel** — Import the same repository, select the Next.js preset, and set the root directory to `frontend`. Use Node.js 22 and set `NEXT_PUBLIC_API_URL` to the Railway HTTPS origin, without `/api`. Optionally set `NEXT_PUBLIC_GITHUB_URL` to the intended portfolio repository. Deploy and copy the Vercel production origin. [Vercel project root configuration](https://vercel.com/docs/builds/configure-a-build)
3. **Railway CORS** — Set `CHESS_ALLOWED_ORIGINS` to the exact Vercel production origin, with scheme and without a trailing slash. Add a custom domain or a stable preview origin as a comma-separated entry if needed. Redeploy the API. Reload the frontend and play a move to verify connectivity.

## Repository layout

| Path | Contents |
| --- | --- |
| `frontend/` | Next.js routes, gameplay UI, engine client, and browser tests |
| `backend/` | Spring Boot API, Java integration tests, and production Dockerfile |
| `src/pas/chess/core/` | Shared original board features and search, plus immutable parameter loading |
| `src/pas/chess/` | Original course agent adapter, sensors, rewards, and training |
| `lib/`, `doc/`, `params.model` | Existing Java dependencies, generated course API docs, and trained checkpoint |
| `tools/CheckAgent.java` | Original-adapter smoke check and prediction parity test |
| `.github/workflows/ci.yml` | Build, tests, and browser verification |

## Limitations and licensing

- Games are in memory in the current tab. The app persists color, difficulty, and sound preferences locally. Threefold repetition and the 50-move rule are automatically adjudicated. Repetition detection requires the move history for that position.
- Rate limits are in-memory and per connecting peer. A reverse proxy can make clients share that limit. A disconnected client’s Java search can continue within its original time budget.
- The existing Boston University `pas-chess-jar-1.1.1`, `jmat-1.0.1`, and `jnn-1.0.0` artifacts have no redistribution terms in their bundled metadata or repository documentation. The original checkout retains them for local training and adapter checks. The production Java artifact and Docker context exclude them and the generated course docs. Obtain permission before making the full checkout or its Git history public. The project owner can select a source license for the code and weights they have rights to release.
- The production Java service uses [chesslib 1.3.7 under Apache 2.0](https://github.com/bhlangonijr/chesslib/blob/1.3.7/LICENSE). Its full license ships in the boot JAR and image. Apache Commons Lang and Spring Boot retain their bundled Apache 2.0 notices.
- Chess pieces are by Colin M. L. Burnett (Cburnett), as supplied by react-chessboard, under CC BY-SA 3.0. The same artwork appears in the screenshots. The frontend ships the license notices for its libraries and assets. [Original artwork](https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces/Standard_transparent) · [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) · [Frontend notices](frontend/public/third-party-notices.txt)
