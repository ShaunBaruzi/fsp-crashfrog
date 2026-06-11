export enum CrashFrogAction {
  INITIALISE = "INITIALISE",
  PLACE_BET = "PLACE_BET",
  CANCEL_BET = "CANCEL_BET",
  START_GAME = "START_GAME",
  STEP = "STEP",
  CASHOUT = "CASHOUT",
}

export enum CrashFrogPhase {
  IDLE = "IDLE",
  BET_PLACED = "BET_PLACED",
  RUNNING = "RUNNING",
  CASHED_OUT = "CASHED_OUT",
  CRASHED = "CRASHED",
  MAX_WIN = "MAX_WIN",
  SETTLED = "SETTLED",
}

export enum CrashFrogRiskLevel {
  SAFE = "SAFE",
  BALANCED = "BALANCED",
  RISKY = "RISKY",
}

export interface CrashFrogRiskConfig {
  targetRtp: number;
  safeSurvival: number;
  balancedSurvival: number;
  riskySurvival: number;
}

export const DEFAULT_CRASHFROG_RISK_CONFIG: CrashFrogRiskConfig = {
  targetRtp: 0.96,
  safeSurvival: 0.8,
  balancedSurvival: 0.6,
  riskySurvival: 0.4,
};

export interface CrashFrogPoint {
  x: number;
  y: number;
}

export interface CrashFrogGridPosition {
  columnIndex: number;
  rowIndex: number;
}

export interface CrashFrogJumpUpdate {
  jumpIndex: number;
  multiplier: number;
  target: CrashFrogPoint;
  gridPosition: CrashFrogGridPosition;
  riskLevel: CrashFrogRiskLevel;
  survivalChance: number;
  willCrash: boolean;
  isFinalJump: boolean;
}

export interface CrashFrogSettlement {
  phase: CrashFrogPhase.CASHED_OUT | CrashFrogPhase.CRASHED | CrashFrogPhase.MAX_WIN | CrashFrogPhase.SETTLED;
  finalMultiplier?: number;
  winAmount: number;
  balance: number;
}

export interface CrashFrogIdleState {
  phase: CrashFrogPhase.IDLE;
  balance: number;
}

export interface CrashFrogBetPlacedState {
  phase: CrashFrogPhase.BET_PLACED;
  balance: number;
  betAmount: number;
  canCancel: boolean;
}

export interface CrashFrogRunningState {
  phase: CrashFrogPhase.RUNNING;
  balance: number;
  betAmount: number;
  currentJumpIndex: number;
  currentRowIndex: number;
  currentMultiplier: number;
  totalJumpCount: number;
  firstChoiceComplete: boolean;
  cashoutUnlocked: boolean;
  riskConfig: CrashFrogRiskConfig;
  latestJump?: CrashFrogJumpUpdate;
  hasCashedOut: boolean;
}

export type CrashFrogClientState =
  | CrashFrogIdleState
  | CrashFrogBetPlacedState
  | CrashFrogRunningState
  | CrashFrogSettlement;

export interface CrashFrogInitialiseResponse {
  kind: "initialise";
  state: CrashFrogIdleState;
}

export interface CrashFrogPlaceBetResponse {
  kind: "placeBet";
  state: CrashFrogBetPlacedState;
}

export interface CrashFrogStartGameResponse {
  kind: "startGame";
  state: CrashFrogRunningState;
}

export interface CrashFrogStepResponse {
  kind: "step";
  state: CrashFrogRunningState;
  jump: CrashFrogJumpUpdate;
}

export interface CrashFrogCashoutResponse {
  kind: "cashout";
  settlement: CrashFrogSettlement;
  jump?: CrashFrogJumpUpdate;
}

export interface CrashFrogCrashResponse {
  kind: "crash";
  settlement?: CrashFrogSettlement;
  jump?: CrashFrogJumpUpdate;
}

export interface CrashFrogMaxWinResponse {
  kind: "maxWin";
  settlement: CrashFrogSettlement;
  jump?: CrashFrogJumpUpdate;
}

export type CrashFrogEngineResponse =
  | CrashFrogInitialiseResponse
  | CrashFrogPlaceBetResponse
  | CrashFrogStartGameResponse
  | CrashFrogStepResponse
  | CrashFrogCashoutResponse
  | CrashFrogCrashResponse
  | CrashFrogMaxWinResponse;

export interface CrashFrogPlaceBetRequest {
  action: CrashFrogAction.PLACE_BET;
  amount: number;
}

export interface CrashFrogCancelBetRequest {
  action: CrashFrogAction.CANCEL_BET;
}

export interface CrashFrogStartGameRequest {
  action: CrashFrogAction.START_GAME;
  tuning?: {
    riskConfig?: Partial<CrashFrogRiskConfig>;
    debugAlwaysWin?: boolean;
  };
}

export interface CrashFrogStepRequest {
  action: CrashFrogAction.STEP;
  requestedRowIndex: number;
  requestedRiskLevel: CrashFrogRiskLevel;
}

export interface CrashFrogCashoutRequest {
  action: CrashFrogAction.CASHOUT;
  requestedMultiplier: number;
}

export type CrashFrogRequest =
  | { action: CrashFrogAction.INITIALISE }
  | CrashFrogPlaceBetRequest
  | CrashFrogCancelBetRequest
  | CrashFrogStartGameRequest
  | CrashFrogStepRequest
  | CrashFrogCashoutRequest;