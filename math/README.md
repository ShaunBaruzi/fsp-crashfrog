# FSP Math Engine

##  Installation

```
$ npm install
```

## Running the app

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Test

```bash
# unit tests
$ npm run test

# e2e tests
$ npm run test:e2e

# test coverage
$ npm run test:cov
```

## RTP Harness

This package includes an engine-only RTP simulation harness that runs directly against the authoritative CrashFrog math logic. It does not require the client, GCS, or any visual interaction.

Run it with:

```bash
$ npm run rtp:harness -- --plays=500000 --risk=balanced --cashout-at=1
```

### What It Does

- simulates a configurable number of complete gameplays
- uses the authoritative shared math in `src/shared/crashfrog.ts`
- reports observed RTP, target RTP, delta, confidence interval, crash rate, cashout rate, max-win rate, and average jumps completed
- prints a live progress counter while the run is executing
- can optionally write JSON output to a file

### Why Risk Strategy Matters

CrashFrog is a player-choice game, so RTP depends on the strategy being simulated.

You should specify:

- the risk path policy: safe, balanced, risky, uniform random, weighted mixed, cycle, or all single-risk strategies separately
- the cashout policy: after jump `n`, or `never` to play until crash or max win

There is no single meaningful RTP value unless the play policy is defined first.

### Command Options

- `--plays=<number>`: number of simulated gameplays. Default `500000`
- `--bet=<milliunits>`: bet per gameplay. Default `1000`
- `--risk=<mode>`: `safe | balanced | risky | uniform | mixed | cycle | all`
- `--cashout-at=<n|never>`: cash out after `n` successful jumps, or `never`
- `--mix-weights=s,b,r`: weights for `mixed` mode as `safe,balanced,risky`. Default `0.4,0.35,0.25`
- `--seed=<number>`: deterministic RNG seed. Default `123456789`
- `--target-rtp=<number>`: override target RTP in the risk config
- `--safe-survival=<number>`: override safe survival probability
- `--balanced-survival=<number>`: override balanced survival probability
- `--risky-survival=<number>`: override risky survival probability
- `--output=<file.json>`: write JSON summary to a file

### Risk Modes

- `safe`: always choose safe
- `balanced`: always choose balanced
- `risky`: always choose risky
- `uniform`: choose safe, balanced, and risky uniformly at random
- `mixed`: choose risk according to `--mix-weights`
- `cycle`: rotate safe, balanced, risky by step
- `all`: run separate summaries for safe-only, balanced-only, and risky-only play

### Examples

Balanced path, cash out after first successful jump:

```bash
$ npm run rtp:harness -- --plays=500000 --risk=balanced --cashout-at=1
```

All single-risk strategies, no cashout:

```bash
$ npm run rtp:harness -- --plays=500000 --risk=all --cashout-at=never
```

Weighted mixed strategy:

```bash
$ npm run rtp:harness -- --plays=500000 --risk=mixed --mix-weights=0.5,0.3,0.2 --cashout-at=2
```

Write JSON output:

```bash
$ npm run rtp:harness -- --plays=500000 --risk=mixed --mix-weights=0.5,0.3,0.2 --cashout-at=1 --output=./rtp-summary.json
```

### Output

The harness prints:

- a live in-place progress counter while the simulation runs
- a summary table at the end for each strategy executed
- detailed totals including wagered, won, average return multiple, standard deviation, and standard error

The reported 95% confidence interval is calculated from the simulated return distribution, so large runs such as `500000` plays produce a much tighter range than small smoke tests.

## Environment variables

- **GAME_MATH_ENDPOINT**

    - **Description:** The endpoint on which the gRPC server runs.
    - **Example value:** - `127.0.0.1:3013`

- **RNG_ENDPOINT**

    - **Description:** RNG service endpoint
    - **Service repository:**: https://github.com/Flutter-Global/fsp-rng
    - **Example value:** - `127.0.0.1:3005`

- **ENV**

    - **Description:** Server environment 
    - **Example value:** - `local`

- **SERVICE_NAME**

    - **Description:** The name of the service 
    - **Example value:** - `math-engine`

## Dependencies

This project depends on [fsp-rng](https://github.com/Flutter-Global/fsp-rng). Make sure you install and run the `rng` microservice as well while running the math engine.
