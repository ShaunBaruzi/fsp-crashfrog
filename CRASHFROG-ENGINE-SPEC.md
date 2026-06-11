# CrashFrog Engine Spec

This document defines the proposed CrashFrog runtime model for a step-based risk ladder game with a mathematically controlled RTP under perfect play.

It replaces the current preplanned crash-index model with a branch-priced state machine.

## Goals

- Keep step-by-step player choice.
- Force a real risk on the first choice.
- Unlock cashout only after the first successful step.
- Ensure no branch is mathematically dominant.
- Ensure perfect play still returns the configured target RTP.
- Keep the frog, lily pads, and crash presentation as the core player fantasy.

## Product Shape

CrashFrog is a single-player step ladder.

At each decision point the player can:

1. Cash out the current value, if cashout is unlocked.
2. Pick one of three branch classes for the next step:
   - Safe
   - Balanced
   - Risky

Each branch has a different survival chance and a different next multiplier, but all three are priced to the same expected value.

That means the player is choosing variance and pacing, not exploitable edge.

## Commercial Rule

Cashout is locked before the first successful step.

This first mandatory choice is where the house edge is inserted.

After the first success, all future choices are conditionally neutral relative to the current state value.

## Configuration

Version 1 target values:

- `targetRtp = 0.96`
- `safeSurvival = 0.80`
- `balancedSurvival = 0.64`
- `riskySurvival = 0.48`
- `rounding = floor_to_2dp`

These values must be stored in server-side config, not client-only config.

## Math Model

### Symbols

- `R` = target RTP
- `M` = current cashout multiplier at the current state
- `q_i` = survival probability of branch `i`
- `M_next_i` = next multiplier for branch `i`

### First Step Pricing

The first step has no prior cashout state, so the next multiplier is priced directly from the target RTP:

$$
M_{1,i} = \left\lfloor 100 \cdot \frac{R}{q_i} \right\rfloor / 100
$$

With `R = 0.96`:

- Safe: `1.20x`
- Balanced: `1.50x`
- Risky: `2.00x`

Expected value of the first choice:

$$
q_i \cdot M_{1,i} \le R
$$

### Later Step Pricing

After the first success, each continuation choice is priced from the current multiplier state:

$$
M_{next,i} = \left\lfloor 100 \cdot \frac{M}{q_i} \right\rfloor / 100
$$

Expected value of continuing on any branch:

$$
q_i \cdot M_{next,i} \approx M
$$

This makes the three branches equal-EV at each live state.

### Rounding Rule

All displayed and settled multipliers use floor rounding to two decimals:

$$
\text{floor2}(x) = \lfloor 100x \rfloor / 100
$$

This keeps realized RTP at or slightly below target, never above target due to rounding.

## Branch Classes

### Safe

- Survival probability: `0.80`
- Theme: brown toad lane
- Experience: lower volatility, smaller increments

### Balanced

- Survival probability: `0.64`
- Theme: neutral lily lane
- Experience: middle ground

### Risky

- Survival probability: `0.48`
- Theme: red frog lane
- Experience: larger jumps, higher crash rate

## Ladder Examples

The following table uses the version 1 configuration.

| Current State | Cashout Now | Safe Next | Balanced Next | Risky Next |
|---|---:|---:|---:|---:|
| Start | locked | 1.20x | 1.50x | 2.00x |
| 1.20x | 1.20x | 1.50x | 1.87x | 2.50x |
| 1.50x | 1.50x | 1.87x | 2.34x | 3.12x |
| 2.00x | 2.00x | 2.50x | 3.12x | 4.16x |
| 2.34x | 2.34x | 2.92x | 3.65x | 4.87x |
| 3.12x | 3.12x | 3.90x | 4.87x | 6.50x |
| 4.16x | 4.16x | 5.20x | 6.50x | 8.66x |

## Round Lifecycle

### 1. INITIALISE

Server returns:

- balance
- bet configuration
- game config
- idle phase

### 2. PLACE_BET

Server:

- validates balance
- opens wager
- deducts stake
- stores pre-round state

Client enters bet-locked state.

### 3. START_GAME

Server:

- creates a new round state
- sets `currentMultiplier = 1.00`
- sets `firstChoiceComplete = false`
- sets `cashoutUnlocked = false`
- sets `settled = false`

Client:

- shows first three choices
- hides or disables cashout

### 4. STEP

Player chooses one branch class.

Server:

1. validates that the round is live
2. resolves the chosen branch to a configured survival probability
3. draws one RNG outcome
4. if fail:
   - set phase to crashed
   - settle loss
   - return crash response
5. if survive:
   - compute next multiplier using the pricing rule
   - update current multiplier
   - set `firstChoiceComplete = true`
   - set `cashoutUnlocked = true`
   - return step success response

Client:

- animates selected pad hop
- animates either survive or crash
- updates displayed multiplier on success
- unlocks cashout after the first success

### 5. CASHOUT

Server:

1. validates that `cashoutUnlocked = true`
2. validates that the round is not already settled
3. settles wager using current multiplier
4. marks round settled exactly once

Client shows cashout result presentation.

### 6. Terminal States

- `CRASHED`
- `CASHED_OUT`
- optional `MAX_WIN` if a cap is introduced later

## Server State

The runtime does not need a full hidden crash plan.

Each live round stores:

- `phase`
- `betAmount`
- `currentMultiplier`
- `stepCount`
- `firstChoiceComplete`
- `cashoutUnlocked`
- `settled`
- `pathHistory`
- `lastBranch`
- `winAmount`, once settled

Optional future fields:

- `maxMultiplierCap`
- `configVersion`
- `riskProfileHistory`

## RNG Resolution

Each step is resolved independently.

Pseudo-flow:

```text
resolveStep(currentMultiplier, branchClass):
  q = configured survival probability for branchClass
  roll = rngService.getUniform01()

  if roll > q:
    return crash

  nextMultiplier = floor2(currentMultiplier / q)
  return survive(nextMultiplier)
```

For the first step, use:

```text
nextMultiplier = floor2(targetRtp / q)
```

instead of `currentMultiplier / q`.

## RTP Guarantee

Perfect play cannot exceed RTP because:

1. the first step is priced from the target RTP
2. later decisions are continuation-neutral relative to the current state value
3. all branch classes at the same state have equal EV

The player can optimize for volatility preference only.

## Client Presentation Rules

The server decides success or crash.

The client decides presentation only.

Recommended mapping:

- Safe: brown toad lane art, calmer motion
- Balanced: neutral lane art
- Risky: red frog lane art, larger leap energy
- Fail: selected lily sinks and triggers crash reveal

The existing cinematic crash and cashout layers can remain.

## Protocol Shape

### START_GAME response

```json
{
  "kind": "startGame",
  "state": {
    "phase": "RUNNING",
    "balance": 0,
    "betAmount": 1000,
    "currentMultiplier": 1,
    "stepCount": 0,
    "cashoutUnlocked": false,
    "firstChoiceComplete": false,
    "availableChoices": ["SAFE", "BALANCED", "RISKY"]
  }
}
```

### STEP success response

```json
{
  "kind": "step",
  "state": {
    "phase": "RUNNING",
    "balance": 0,
    "betAmount": 1000,
    "currentMultiplier": 1.5,
    "stepCount": 1,
    "cashoutUnlocked": true,
    "firstChoiceComplete": true,
    "availableChoices": ["SAFE", "BALANCED", "RISKY"]
  },
  "result": {
    "branch": "BALANCED",
    "survived": true,
    "nextMultiplier": 1.5
  }
}
```

### STEP crash response

```json
{
  "kind": "crash",
  "result": {
    "branch": "RISKY",
    "survived": false
  }
}
```

### CASHOUT response

```json
{
  "kind": "cashout",
  "settlement": {
    "phase": "CASHED_OUT",
    "finalMultiplier": 3.12,
    "winAmount": 3120,
    "balance": 0
  }
}
```

## Validation Rules

Server must reject:

- cashout before first successful step
- step after settlement
- step when wager is not open
- branch names outside configured set
- duplicate settlement attempts

## Future Extensions

Possible later additions without breaking the core model:

- max multiplier cap
- branded branch naming per skin
- adaptive animation intensity per branch class
- extra cosmetic frog characters attached to safe or risky lanes
- featured bonus rounds that temporarily replace the base branch probabilities

## Migration Notes

The current prebuilt round plan, jump-index crash model, and event-weight debug panel are not part of this design.

They should be replaced by:

- target RTP config
- branch survival config
- multiplier pricing helper
- per-step RNG resolution

## Open Decisions

- confirm target RTP
- confirm branch survival values
- confirm whether a max multiplier cap is needed
- confirm whether client should show raw percentages or themed labels only
