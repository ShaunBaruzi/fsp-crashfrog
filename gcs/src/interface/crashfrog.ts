export enum CrashFrogAction {
  INITIALISE = 'INITIALISE',
  PLACE_BET = 'PLACE_BET',
  CANCEL_BET = 'CANCEL_BET',
  START_GAME = 'START_GAME',
  STEP = 'STEP',
  CASHOUT = 'CASHOUT',
}

export enum CrashFrogPhase {
  IDLE = 'IDLE',
  BET_PLACED = 'BET_PLACED',
  RUNNING = 'RUNNING',
  CASHED_OUT = 'CASHED_OUT',
  CRASHED = 'CRASHED',
  MAX_WIN = 'MAX_WIN',
  SETTLED = 'SETTLED',
}

export enum CrashFrogRiskLevel {
  SAFE = 'SAFE',
  BALANCED = 'BALANCED',
  RISKY = 'RISKY',
}

export interface CrashFrogRiskConfig {
  targetRtp: number;
  safeSurvival: number;
  balancedSurvival: number;
  riskySurvival: number;
}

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

export interface CrashFrogStatePayload {
  phase: CrashFrogPhase;
  balance: number;
  betAmount?: number;
  currentJumpIndex?: number;
  currentRowIndex?: number;
  currentMultiplier?: number;
  totalJumpCount?: number;
  firstChoiceComplete?: boolean;
  cashoutUnlocked?: boolean;
  riskConfig?: CrashFrogRiskConfig;
  latestJump?: CrashFrogJumpUpdate;
  hasCashedOut?: boolean;
}

export interface CrashFrogEngineResponse {
  kind: 'initialise' | 'placeBet' | 'startGame' | 'step' | 'cashout' | 'crash' | 'maxWin';
  state?: CrashFrogStatePayload;
  jump?: CrashFrogJumpUpdate;
  settlement?: CrashFrogSettlement;
}