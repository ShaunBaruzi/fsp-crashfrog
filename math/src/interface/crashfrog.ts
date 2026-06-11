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

export const CRASHFROG_RNG_SLOT_COUNT = 10;

export const CRASHFROG_RISK_LEVELS: CrashFrogRiskLevel[] = [
  CrashFrogRiskLevel.SAFE,
  CrashFrogRiskLevel.BALANCED,
  CrashFrogRiskLevel.RISKY,
];

export const DEFAULT_CRASHFROG_RISK_CONFIG: CrashFrogRiskConfig = {
  targetRtp: 0.96,
  safeSurvival: 0.8,
  balancedSurvival: 0.6,
  riskySurvival: 0.4,
};

export enum CrashFrogPhase {
  IDLE = 'IDLE',
  BET_PLACED = 'BET_PLACED',
  RUNNING = 'RUNNING',
  CASHED_OUT = 'CASHED_OUT',
  CRASHED = 'CRASHED',
  MAX_WIN = 'MAX_WIN',
  SETTLED = 'SETTLED',
}

export interface CrashFrogPoint {
  x: number;
  y: number;
}

export interface CrashFrogGridPosition {
  columnIndex: number;
  rowIndex: number;
}

export interface CrashFrogJumpDefinition {
  jumpIndex: number;
  target: CrashFrogPoint;
  gridPosition: CrashFrogGridPosition;
  riskLevel: CrashFrogRiskLevel;
  survivalChance: number;
  previousMultiplier: number;
  resolvedMultiplier: number;
  willCrash: boolean;
  isFinalJump: boolean;
}

export interface CrashFrogMathState {
  currentJumpIndex: number;
  currentRowIndex: number;
  currentMultiplier: number;
  hasStarted: boolean;
  hasCashedOut: boolean;
  firstChoiceComplete: boolean;
  cashoutUnlocked: boolean;
  settled: boolean;
  cashoutMultiplier?: number;
  riskConfig: CrashFrogRiskConfig;
  debugAlwaysWin?: boolean;
}

export interface CrashFrogStepResult {
  jump: CrashFrogJumpDefinition;
  currentJumpIndex: number;
  currentMultiplier: number;
  firstChoiceComplete: boolean;
  cashoutUnlocked: boolean;
  reachedCrash: boolean;
  reachedMaxWin: boolean;
}