import {
  CRASHFROG_RISK_LEVELS,
  CRASHFROG_RNG_SLOT_COUNT,
  DEFAULT_CRASHFROG_RISK_CONFIG,
  CrashFrogJumpDefinition,
  CrashFrogMathState,
  CrashFrogRiskConfig,
  CrashFrogRiskLevel,
  CrashFrogStepResult,
} from '../interface/crashfrog';

const BOARD_COLUMN_ROW_COUNTS = [3, 4, 5, 6, 7, 7, 7, 7, 7, 7, 7, 6, 5, 4, 3] as const;
export const CRASHFROG_TOTAL_JUMP_COUNT = 15;
const BOARD_TOTAL_ROWS = 11;
export const CRASHFROG_START_ROW_INDEX = 5;
const BOARD_START_X = 470;
const BOARD_START_Y = 120;
const BOARD_PAD_X_SPACING = 186;
const BOARD_PAD_Y_SPACING = 74;

function roundDownMultiplier(value: number): number {
  return Math.max(1, Math.floor(value * 100) / 100);
}

function roundProbability(value: number): number {
  return Math.round(value * 10) / 10;
}

export function sanitizeRiskConfig(riskConfig?: Partial<CrashFrogRiskConfig> | null): CrashFrogRiskConfig {
  const candidateConfig: CrashFrogRiskConfig = {
    targetRtp: Number(riskConfig?.targetRtp ?? DEFAULT_CRASHFROG_RISK_CONFIG.targetRtp),
    safeSurvival: roundProbability(Number(riskConfig?.safeSurvival ?? DEFAULT_CRASHFROG_RISK_CONFIG.safeSurvival)),
    balancedSurvival: roundProbability(
      Number(riskConfig?.balancedSurvival ?? DEFAULT_CRASHFROG_RISK_CONFIG.balancedSurvival),
    ),
    riskySurvival: roundProbability(Number(riskConfig?.riskySurvival ?? DEFAULT_CRASHFROG_RISK_CONFIG.riskySurvival)),
  };

  const targetRtp = Math.min(0.99, Math.max(0.5, Number(candidateConfig.targetRtp.toFixed(2))));
  const normalizedConfig = {
    targetRtp,
    safeSurvival: Math.min(0.9, Math.max(0.1, candidateConfig.safeSurvival)),
    balancedSurvival: Math.min(0.9, Math.max(0.1, candidateConfig.balancedSurvival)),
    riskySurvival: Math.min(0.9, Math.max(0.1, candidateConfig.riskySurvival)),
  } satisfies CrashFrogRiskConfig;

  if (
    normalizedConfig.safeSurvival <= normalizedConfig.balancedSurvival ||
    normalizedConfig.balancedSurvival <= normalizedConfig.riskySurvival
  ) {
    return { ...DEFAULT_CRASHFROG_RISK_CONFIG };
  }

  return normalizedConfig;
}

function getColumnInset(columnIndex: number): number {
  const padCount = BOARD_COLUMN_ROW_COUNTS[columnIndex] ?? 0;
  return Math.floor((BOARD_TOTAL_ROWS - padCount) / 2);
}

function hasPadAt(columnIndex: number, rowIndex: number): boolean {
  const columnPadCount = BOARD_COLUMN_ROW_COUNTS[columnIndex];

  if (!columnPadCount) {
    return false;
  }

  const inset = getColumnInset(columnIndex);
  return rowIndex >= inset && rowIndex < inset + columnPadCount;
}

function getBoardPosition(columnIndex: number, rowIndex: number) {
  return {
    x: BOARD_START_X + columnIndex * BOARD_PAD_X_SPACING,
    y: BOARD_START_Y + rowIndex * BOARD_PAD_Y_SPACING,
  };
}

export function getSurvivalChance(riskLevel: CrashFrogRiskLevel, riskConfig: CrashFrogRiskConfig): number {
  switch (riskLevel) {
    case CrashFrogRiskLevel.SAFE:
      return riskConfig.safeSurvival;
    case CrashFrogRiskLevel.RISKY:
      return riskConfig.riskySurvival;
    default:
      return riskConfig.balancedSurvival;
  }
}

export function getProjectedMultiplier(
  currentMultiplier: number,
  riskLevel: CrashFrogRiskLevel,
  riskConfig: CrashFrogRiskConfig,
  firstChoiceComplete: boolean,
): number {
  const survivalChance = getSurvivalChance(riskLevel, riskConfig);
  const pricingBase = firstChoiceComplete ? currentMultiplier : riskConfig.targetRtp;

  return roundDownMultiplier(pricingBase / survivalChance);
}

function buildJumpDefinition(
  jumpIndex: number,
  rowIndex: number,
  riskLevel: CrashFrogRiskLevel,
  survivalChance: number,
  previousMultiplier: number,
  resolvedMultiplier: number,
  willCrash: boolean,
): CrashFrogJumpDefinition {
  return {
    jumpIndex,
    target: getBoardPosition(jumpIndex, rowIndex),
    gridPosition: {
      columnIndex: jumpIndex,
      rowIndex,
    },
    riskLevel,
    survivalChance,
    previousMultiplier,
    resolvedMultiplier,
    willCrash,
    isFinalJump: jumpIndex === CRASHFROG_TOTAL_JUMP_COUNT - 1,
  };
}

export function createInitialMathState(
  riskConfig?: Partial<CrashFrogRiskConfig> | null,
  debugAlwaysWin = false,
): CrashFrogMathState {
  return {
    currentJumpIndex: -1,
    currentRowIndex: CRASHFROG_START_ROW_INDEX,
    currentMultiplier: 1,
    hasStarted: true,
    hasCashedOut: false,
    firstChoiceComplete: false,
    cashoutUnlocked: false,
    settled: false,
    riskConfig: sanitizeRiskConfig(riskConfig),
    debugAlwaysWin,
  };
}

export function advanceRound(
  mathState: CrashFrogMathState,
  requestedRowIndex: number,
  riskLevel: CrashFrogRiskLevel,
  randomValue: number,
): CrashFrogStepResult {
  const nextJumpIndex = Math.min(mathState.currentJumpIndex + 1, CRASHFROG_TOTAL_JUMP_COUNT - 1);

  if (!CRASHFROG_RISK_LEVELS.includes(riskLevel)) {
    throw new Error('CrashFrog step request is missing a valid risk level.');
  }

  if (!hasPadAt(nextJumpIndex, requestedRowIndex)) {
    throw new Error('Requested CrashFrog pad is not available in the next column.');
  }

  const survivalChance = getSurvivalChance(riskLevel, mathState.riskConfig);
  const threshold = Math.max(1, Math.min(CRASHFROG_RNG_SLOT_COUNT, Math.round(survivalChance * CRASHFROG_RNG_SLOT_COUNT)));
  const safeRandomValue = Math.max(1, Math.min(CRASHFROG_RNG_SLOT_COUNT, Math.floor(randomValue)));
  const willCrash = mathState.debugAlwaysWin ? false : safeRandomValue > threshold;
  const resolvedMultiplier = willCrash
    ? mathState.currentMultiplier
    : getProjectedMultiplier(
        mathState.currentMultiplier,
        riskLevel,
        mathState.riskConfig,
        mathState.firstChoiceComplete,
      );
  const jump = buildJumpDefinition(
    nextJumpIndex,
    requestedRowIndex,
    riskLevel,
    survivalChance,
    mathState.currentMultiplier,
    resolvedMultiplier,
    willCrash,
  );

  mathState.currentJumpIndex = jump.jumpIndex;
  mathState.currentRowIndex = requestedRowIndex;
  mathState.currentMultiplier = resolvedMultiplier;
  mathState.firstChoiceComplete = true;
  mathState.cashoutUnlocked = !willCrash;

  return {
    jump,
    currentJumpIndex: mathState.currentJumpIndex,
    currentMultiplier: mathState.currentMultiplier,
    firstChoiceComplete: mathState.firstChoiceComplete,
    cashoutUnlocked: mathState.cashoutUnlocked,
    reachedCrash: willCrash,
    reachedMaxWin: jump.isFinalJump && !willCrash,
  };
}

export function parseMathState(mathState: string | undefined): CrashFrogMathState | null {
  if (!mathState) {
    return null;
  }

  const parsedState = JSON.parse(mathState) as CrashFrogMathState;

  return parsedState?.riskConfig ? parsedState : null;
}

export function stringifyMathState(mathState: CrashFrogMathState): string {
  return JSON.stringify(mathState);
}