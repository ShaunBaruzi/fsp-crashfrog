import { writeFileSync } from 'node:fs';

import {
  advanceRound,
  createInitialMathState,
  CRASHFROG_TOTAL_JUMP_COUNT,
  sanitizeRiskConfig,
} from '../src/shared/crashfrog';
import {
  CrashFrogMathState,
  CrashFrogRiskConfig,
  CrashFrogRiskLevel,
  DEFAULT_CRASHFROG_RISK_CONFIG,
} from '../src/interface/crashfrog';

const BOARD_ROW_COUNTS = [7, 9, 11, 13, 15, 15, 15, 13, 11, 9, 7] as const;
const DEFAULT_PLAYS = 500_000;
const DEFAULT_BET = 1000;
const DEFAULT_SEED = 123456789;

type RiskMode = 'safe' | 'balanced' | 'risky' | 'uniform' | 'mixed' | 'cycle' | 'all';

interface MixWeights {
  safe: number;
  balanced: number;
  risky: number;
}

interface HarnessOptions {
  plays: number;
  betAmount: number;
  riskMode: RiskMode;
  cashoutAt: number | null;
  seed: number;
  outputPath: string | null;
  riskConfig: CrashFrogRiskConfig;
  mixWeights: MixWeights;
}

interface StrategyDefinition {
  label: string;
  chooseRiskLevel: (playIndex: number, stepIndex: number, state: CrashFrogMathState, random: () => number) => CrashFrogRiskLevel;
}

interface SimulationSummary {
  strategy: string;
  plays: number;
  betAmount: number;
  totalWagered: number;
  totalWon: number;
  observedRtp: number;
  targetRtp: number;
  deltaFromTarget: number;
  crashRate: number;
  cashoutRate: number;
  maxWinRate: number;
  averageJumpsCompleted: number;
  averageReturnMultiple: number;
  standardDeviation: number;
  standardError: number;
  ci95Low: number;
  ci95High: number;
  cashoutAt: number | null;
  riskConfig: CrashFrogRiskConfig;
  mixWeights?: MixWeights;
}

const DEFAULT_MIX_WEIGHTS: MixWeights = {
  safe: 0.4,
  balanced: 0.35,
  risky: 0.25,
};

function printUsage(): void {
  process.stdout.write(
    [
      'Usage: npm run rtp:harness -- --plays=500000 --risk=balanced --cashout-at=1',
      '',
      'Options:',
      '  --plays=<number>           Number of simulated gameplays. Default 500000.',
      '  --bet=<milliunits>         Bet amount per gameplay. Default 1000.',
      '  --risk=<mode>              safe | balanced | risky | uniform | mixed | cycle | all',
      '  --cashout-at=<n|never>     Cash out after n successful jumps, or never.',
      '  --mix-weights=s,b,r        Weights for mixed risk mode. Default 0.4,0.35,0.25.',
      '  --seed=<number>            Deterministic RNG seed. Default 123456789.',
      '  --target-rtp=<number>      Override target RTP in risk config.',
      '  --safe-survival=<number>   Override safe survival probability.',
      '  --balanced-survival=<n>    Override balanced survival probability.',
      '  --risky-survival=<number>  Override risky survival probability.',
      '  --output=<file.json>       Write JSON summary to a file.',
      '',
      'Examples:',
      '  npm run rtp:harness -- --plays=500000 --risk=balanced --cashout-at=1',
      '  npm run rtp:harness -- --plays=500000 --risk=all --cashout-at=never',
      '  npm run rtp:harness -- --plays=250000 --risk=uniform --cashout-at=2 --seed=42',
      '  npm run rtp:harness -- --plays=500000 --risk=mixed --mix-weights=0.5,0.3,0.2 --cashout-at=2',
      '',
    ].join('\n'),
  );
}

function parseInteger(value: string, label: string): number {
  const parsedValue = Number.parseInt(value, 10);

  if (!Number.isFinite(parsedValue) || parsedValue <= 0) {
    throw new Error(`${label} must be a positive integer.`);
  }

  return parsedValue;
}

function parseFloatValue(value: string, label: string): number {
  const parsedValue = Number(value);

  if (!Number.isFinite(parsedValue)) {
    throw new Error(`${label} must be a valid number.`);
  }

  return parsedValue;
}

function parseRiskMode(value: string): RiskMode {
  const normalizedValue = value.toLowerCase();

  if (
    normalizedValue === 'safe' ||
    normalizedValue === 'balanced' ||
    normalizedValue === 'risky' ||
    normalizedValue === 'uniform' ||
    normalizedValue === 'mixed' ||
    normalizedValue === 'cycle' ||
    normalizedValue === 'all'
  ) {
    return normalizedValue;
  }

  throw new Error(`Unsupported risk mode "${value}".`);
}

function parseCashoutAt(value: string): number | null {
  if (value.toLowerCase() === 'never') {
    return null;
  }

  return parseInteger(value, 'cashout-at');
}

function parseMixWeights(value: string): MixWeights {
  const parts = value.split(',').map((entry) => Number(entry.trim()));

  if (parts.length !== 3 || parts.some((entry) => !Number.isFinite(entry) || entry < 0)) {
    throw new Error('mix-weights must be three non-negative numbers: safe,balanced,risky');
  }

  const safe = parts[0];
  const balanced = parts[1];
  const risky = parts[2];

  if (safe == null || balanced == null || risky == null) {
    throw new Error('mix-weights must contain safe, balanced, and risky values.');
  }

  const total = safe + balanced + risky;

  if (total <= 0) {
    throw new Error('mix-weights must sum to more than zero.');
  }

  return {
    safe: safe / total,
    balanced: balanced / total,
    risky: risky / total,
  };
}

function parseArgs(argv: string[]): HarnessOptions {
  const overrides: Partial<CrashFrogRiskConfig> = {};
  let plays = DEFAULT_PLAYS;
  let betAmount = DEFAULT_BET;
  let riskMode: RiskMode = 'balanced';
  let cashoutAt: number | null = 1;
  let seed = DEFAULT_SEED;
  let outputPath: string | null = null;
  let mixWeights = { ...DEFAULT_MIX_WEIGHTS };

  for (const argument of argv) {
    if (argument === '--help' || argument === '-h') {
      printUsage();
      process.exit(0);
    }

    if (!argument.startsWith('--')) {
      throw new Error(`Unexpected argument: ${argument}`);
    }

    const [rawKey, rawValue] = argument.slice(2).split('=');
    const key = rawKey?.trim();
    const value = rawValue?.trim();

    if (!key || value == null || value.length === 0) {
      throw new Error(`Argument "${argument}" must use --key=value format.`);
    }

    switch (key) {
      case 'plays':
        plays = parseInteger(value, 'plays');
        break;
      case 'bet':
        betAmount = parseInteger(value, 'bet');
        break;
      case 'risk':
        riskMode = parseRiskMode(value);
        break;
      case 'cashout-at':
        cashoutAt = parseCashoutAt(value);
        break;
      case 'mix-weights':
        mixWeights = parseMixWeights(value);
        break;
      case 'seed':
        seed = parseInteger(value, 'seed');
        break;
      case 'output':
        outputPath = value;
        break;
      case 'target-rtp':
        overrides.targetRtp = parseFloatValue(value, 'target-rtp');
        break;
      case 'safe-survival':
        overrides.safeSurvival = parseFloatValue(value, 'safe-survival');
        break;
      case 'balanced-survival':
        overrides.balancedSurvival = parseFloatValue(value, 'balanced-survival');
        break;
      case 'risky-survival':
        overrides.riskySurvival = parseFloatValue(value, 'risky-survival');
        break;
      default:
        throw new Error(`Unsupported option --${key}`);
    }
  }

  return {
    plays,
    betAmount,
    riskMode,
    cashoutAt,
    seed,
    outputPath,
    mixWeights,
    riskConfig: sanitizeRiskConfig({
      ...DEFAULT_CRASHFROG_RISK_CONFIG,
      ...overrides,
    }),
  };
}

function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;

  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function getRandomSlot(random: () => number): number {
  return Math.floor(random() * 10) + 1;
}

function getRowInset(rowIndex: number): number {
  const padCount = BOARD_ROW_COUNTS[rowIndex] ?? 0;
  return Math.floor((CRASHFROG_TOTAL_JUMP_COUNT - padCount) / 2);
}

function hasPadAt(columnIndex: number, rowIndex: number): boolean {
  const padCount = BOARD_ROW_COUNTS[rowIndex];

  if (!padCount) {
    return false;
  }

  const inset = getRowInset(rowIndex);
  return columnIndex >= inset && columnIndex < inset + padCount;
}

function getLegalRowsForColumn(columnIndex: number): number[] {
  const legalRows: number[] = [];

  for (let rowIndex = 0; rowIndex < BOARD_ROW_COUNTS.length; rowIndex += 1) {
    if (hasPadAt(columnIndex, rowIndex)) {
      legalRows.push(rowIndex);
    }
  }

  return legalRows;
}

function chooseRequestedRowIndex(nextJumpIndex: number): number {
  const legalRows = getLegalRowsForColumn(nextJumpIndex);

  if (legalRows.length === 0) {
    throw new Error(`No legal rows available for jump index ${nextJumpIndex}.`);
  }

  return legalRows[Math.floor(legalRows.length / 2)] ?? legalRows[0] ?? 0;
}

function buildStrategies(riskMode: RiskMode, mixWeights: MixWeights): StrategyDefinition[] {
  const singleRiskStrategy = (label: string, riskLevel: CrashFrogRiskLevel): StrategyDefinition => ({
    label,
    chooseRiskLevel: () => riskLevel,
  });

  switch (riskMode) {
    case 'safe':
      return [singleRiskStrategy('safe', CrashFrogRiskLevel.SAFE)];
    case 'balanced':
      return [singleRiskStrategy('balanced', CrashFrogRiskLevel.BALANCED)];
    case 'risky':
      return [singleRiskStrategy('risky', CrashFrogRiskLevel.RISKY)];
    case 'uniform':
      return [
        {
          label: 'uniform',
          chooseRiskLevel: (_playIndex, _stepIndex, _state, random) => {
            const roll = random();
            if (roll < 1 / 3) {
              return CrashFrogRiskLevel.SAFE;
            }
            if (roll < 2 / 3) {
              return CrashFrogRiskLevel.BALANCED;
            }
            return CrashFrogRiskLevel.RISKY;
          },
        },
      ];
    case 'mixed':
      return [
        {
          label: `mixed(${mixWeights.safe.toFixed(2)}/${mixWeights.balanced.toFixed(2)}/${mixWeights.risky.toFixed(2)})`,
          chooseRiskLevel: (_playIndex, _stepIndex, _state, random) => {
            const roll = random();
            if (roll < mixWeights.safe) {
              return CrashFrogRiskLevel.SAFE;
            }
            if (roll < mixWeights.safe + mixWeights.balanced) {
              return CrashFrogRiskLevel.BALANCED;
            }
            return CrashFrogRiskLevel.RISKY;
          },
        },
      ];
    case 'cycle':
      return [
        {
          label: 'cycle',
          chooseRiskLevel: (_playIndex, stepIndex) => {
            const sequence = [CrashFrogRiskLevel.SAFE, CrashFrogRiskLevel.BALANCED, CrashFrogRiskLevel.RISKY] as const;
            return sequence[stepIndex % sequence.length] ?? CrashFrogRiskLevel.BALANCED;
          },
        },
      ];
    case 'all':
      return [
        singleRiskStrategy('safe', CrashFrogRiskLevel.SAFE),
        singleRiskStrategy('balanced', CrashFrogRiskLevel.BALANCED),
        singleRiskStrategy('risky', CrashFrogRiskLevel.RISKY),
      ];
  }
}

function shouldCashOut(state: CrashFrogMathState, cashoutAt: number | null): boolean {
  if (cashoutAt == null) {
    return false;
  }

  return state.cashoutUnlocked && state.currentJumpIndex + 1 >= cashoutAt;
}

function renderProgress(strategyLabel: string, currentPlay: number, totalPlays: number): void {
  const percent = ((currentPlay / totalPlays) * 100).toFixed(2).padStart(6, ' ');
  const counter = `${currentPlay}`.padStart(String(totalPlays).length, ' ');
  process.stdout.write(`\r[${strategyLabel}] play ${counter}/${totalPlays} (${percent}%)`);
}

function endProgressLine(): void {
  process.stdout.write('\n');
}

function runSimulation(
  strategy: StrategyDefinition,
  options: HarnessOptions,
  random: () => number,
): SimulationSummary {
  let totalWagered = 0;
  let totalWon = 0;
  let crashCount = 0;
  let cashoutCount = 0;
  let maxWinCount = 0;
  let totalJumpsCompleted = 0;
  let sumReturnsPerBet = 0;
  let sumSquaresReturnsPerBet = 0;

  for (let playIndex = 0; playIndex < options.plays; playIndex += 1) {
    renderProgress(strategy.label, playIndex + 1, options.plays);
    const mathState = createInitialMathState(options.riskConfig, false);
    let playWin = 0;

    totalWagered += options.betAmount;

    while (!mathState.settled) {
      if (shouldCashOut(mathState, options.cashoutAt)) {
        const finalMultiplier = Math.max(1, Number(mathState.currentMultiplier.toFixed(2)));
        playWin = Math.round(options.betAmount * finalMultiplier);
        mathState.hasCashedOut = true;
        mathState.settled = true;
        mathState.cashoutMultiplier = finalMultiplier;
        cashoutCount += 1;
        break;
      }

      const nextJumpIndex = Math.min(mathState.currentJumpIndex + 1, CRASHFROG_TOTAL_JUMP_COUNT - 1);
      const requestedRowIndex = chooseRequestedRowIndex(nextJumpIndex);
      const riskLevel = strategy.chooseRiskLevel(playIndex, nextJumpIndex, mathState, random);
      const stepResult = advanceRound(mathState, requestedRowIndex, riskLevel, getRandomSlot(random));

      if (stepResult.reachedCrash) {
        crashCount += 1;
        mathState.settled = true;
        playWin = 0;
        break;
      }

      if (stepResult.reachedMaxWin) {
        playWin = Math.round(options.betAmount * stepResult.currentMultiplier);
        maxWinCount += 1;
        mathState.settled = true;
        break;
      }
    }

    totalWon += playWin;
    totalJumpsCompleted += Math.max(0, mathState.currentJumpIndex + (mathState.settled && !mathState.hasCashedOut && playWin === 0 ? 0 : 1));

    const returnPerBet = playWin / options.betAmount;
    sumReturnsPerBet += returnPerBet;
    sumSquaresReturnsPerBet += returnPerBet * returnPerBet;
  }

  const observedRtp = totalWon / totalWagered;
  const averageReturnMultiple = sumReturnsPerBet / options.plays;
  const variance = Math.max(0, sumSquaresReturnsPerBet / options.plays - averageReturnMultiple ** 2);
  const standardDeviation = Math.sqrt(variance);
  const standardError = standardDeviation / Math.sqrt(options.plays);
  const ci95Low = averageReturnMultiple - 1.96 * standardError;
  const ci95High = averageReturnMultiple + 1.96 * standardError;

  endProgressLine();

  const summary: SimulationSummary = {
    strategy: strategy.label,
    plays: options.plays,
    betAmount: options.betAmount,
    totalWagered,
    totalWon,
    observedRtp,
    targetRtp: options.riskConfig.targetRtp,
    deltaFromTarget: observedRtp - options.riskConfig.targetRtp,
    crashRate: crashCount / options.plays,
    cashoutRate: cashoutCount / options.plays,
    maxWinRate: maxWinCount / options.plays,
    averageJumpsCompleted: totalJumpsCompleted / options.plays,
    averageReturnMultiple,
    standardDeviation,
    standardError,
    ci95Low,
    ci95High,
    cashoutAt: options.cashoutAt,
    riskConfig: options.riskConfig,
  };

  if (strategy.label.startsWith('mixed(')) {
    summary.mixWeights = options.mixWeights;
  }

  return summary;
}

function formatPercent(value: number): string {
  return `${(value * 100).toFixed(3)}%`;
}

function formatMoney(value: number): string {
  return (value / 1000).toFixed(2);
}

function formatColumn(value: string, width: number): string {
  return value.padEnd(width, ' ');
}

function printSummaryTable(summaries: SimulationSummary[]): void {
  const headers = ['strategy', 'plays', 'cashout', 'rtp', 'target', 'delta', '95% ci', 'crash', 'cashout', 'max win', 'avg jumps'];
  const rows = summaries.map((summary) => [
    summary.strategy,
    String(summary.plays),
    summary.cashoutAt == null ? 'never' : String(summary.cashoutAt),
    formatPercent(summary.observedRtp),
    formatPercent(summary.targetRtp),
    formatPercent(summary.deltaFromTarget),
    `${formatPercent(summary.ci95Low)} .. ${formatPercent(summary.ci95High)}`,
    formatPercent(summary.crashRate),
    formatPercent(summary.cashoutRate),
    formatPercent(summary.maxWinRate),
    summary.averageJumpsCompleted.toFixed(3),
  ]);
  const widths = headers.map((header, index) => Math.max(header.length, ...rows.map((row) => row[index]?.length ?? 0)));
  const headerLine = headers.map((header, index) => formatColumn(header, widths[index] ?? header.length)).join(' | ');
  const separatorLine = widths.map((width) => '-'.repeat(width)).join('-|-');
  const bodyLines = rows.map((row) => row.map((value, index) => formatColumn(value, widths[index] ?? value.length)).join(' | '));

  process.stdout.write([headerLine, separatorLine, ...bodyLines, ''].join('\n'));
}

function printSummaryDetails(summaries: SimulationSummary[]): void {
  for (const summary of summaries) {
    process.stdout.write(
      [
        `${summary.strategy}`,
        `  wagered: ${summary.totalWagered} (${formatMoney(summary.totalWagered)})`,
        `  won:     ${summary.totalWon} (${formatMoney(summary.totalWon)})`,
        `  avg return multiple: ${summary.averageReturnMultiple.toFixed(5)}x`,
        `  std dev: ${summary.standardDeviation.toFixed(5)}`,
        `  std err: ${summary.standardError.toFixed(6)}`,
        '',
      ].join('\n'),
    );
  }
}

function main(): void {
  try {
    const options = parseArgs(process.argv.slice(2));
    const random = createSeededRandom(options.seed);
    const strategies = buildStrategies(options.riskMode, options.mixWeights);
    const summaries = strategies.map((strategy) => runSimulation(strategy, options, random));

    process.stdout.write(
      [
        'CrashFrog RTP harness',
        `plays: ${options.plays}`,
        `risk mode: ${options.riskMode}`,
        `cashout-at: ${options.cashoutAt ?? 'never'}`,
        `seed: ${options.seed}`,
        options.riskMode === 'mixed'
          ? `mix weights: safe=${options.mixWeights.safe.toFixed(3)}, balanced=${options.mixWeights.balanced.toFixed(3)}, risky=${options.mixWeights.risky.toFixed(3)}`
          : null,
        '',
        options.riskMode === 'all'
          ? 'Note: yes, risk path matters. This run reports separate RTP summaries for safe, balanced, and risky-only play.'
          : options.riskMode === 'mixed'
            ? 'Note: risk path matters. This run uses a weighted mixed-risk policy across safe, balanced, and risky choices.'
          : 'Note: yes, risk path matters. This run measures RTP for the specific risk strategy you selected.',
        '',
      ].filter((line): line is string => line !== null).join('\n'),
    );

    printSummaryTable(summaries);
    printSummaryDetails(summaries);

    if (options.outputPath) {
      writeFileSync(options.outputPath, `${JSON.stringify(summaries, null, 2)}\n`, 'utf8');
      process.stdout.write(`Wrote JSON summary to ${options.outputPath}\n`);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    process.stderr.write(`${message}\n\n`);
    printUsage();
    process.exit(1);
  }
}

main();