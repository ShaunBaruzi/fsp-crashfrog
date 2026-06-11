# CrashFrog Architecture

The current implementation notes below describe the existing sandbox shape.

The proposed replacement model for the step-based RTP-controlled version is documented in [CRASHFROG-ENGINE-SPEC.md](CRASHFROG-ENGINE-SPEC.md).

CrashFrog is being rebuilt from the current HiLo-derived sandbox into a single-player, on-demand crash game.

## Session Flow

1. `INITIALISE`
   - GCS opens or resumes a session.
   - Client receives idle state, balance, and bet configuration.
2. `PLACE_BET`
   - GCS opens the wager and deducts balance.
   - Client enters a bet-locked pre-start state.
3. `CANCEL_BET`
   - GCS voids the wager before the round begins.
   - Client returns to idle.
4. `START_GAME`
   - Math engine generates the full round plan in memory.
   - Client starts frog movement after the start acknowledgement.
5. `STEP`
   - Engine returns one discrete jump update at a time.
   - Client animates toward the provided coordinates and reacts to pad modifiers.
6. `CASHOUT`
   - GCS settles the current wager with the current multiplier.
   - Client shows a cashed-out state while the frog may continue visually until crash.
7. Terminal states
   - Crash: immediate loss settlement.
   - Max win: immediate win settlement.

## Engine Responsibilities

- Build a deterministic round plan containing:
  - jump count
  - path coordinates
  - multiplier at each pad
  - special pad modifiers
  - crash index
- Preserve this plan in math state so later `STEP` and `CASHOUT` requests do not recalculate it.

## GCS Responsibilities

- Keep wagering and state transitions transactional.
- Split wager acceptance from round start.
- Allow `STEP` responses to keep the wager open until crash, cashout, or max win.
- Settle exactly once for cashout, crash, or max win.

## Client Responsibilities

- Render a single-player SVG pond world.
- Keep the bottom panel focused on bet sizing and the main action button.
- Animate using discrete jump updates instead of a streamed multiplier.
- Interpret special pad events:
  - `RED_FROG_BONUS`
  - `BROWN_TOAD_PENALTY`
  - `SINKING_PAD`

## Current Implementation Order

1. Protocol and state model
2. Math round-plan generation
3. GCS flow split for place-bet/start/step/cashout
4. React UI rewrite
5. Visual polish and effect layers