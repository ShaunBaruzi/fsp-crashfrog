import { Injectable, Logger } from '@nestjs/common';
import { RngService } from '../rng/rng.service';
import {
  GetStartupDataResponse,
  GetStartupDataRequest,
  ExecuteBetMathRequest,
  ExecuteBetMathResponse,
  ExecuteStepMathRequest,
  ExecuteStepMathResponse,
  ExecuteEndGameMathRequest,
  ExecuteEndGameMathResponse,
} from '@flutter-global/fsp-platform-proto/dist/v1.0/math-engine';
import { RpcException } from '@nestjs/microservices';
import {
  advanceRound,
  CRASHFROG_START_ROW_INDEX,
  CRASHFROG_TOTAL_JUMP_COUNT,
  createInitialMathState,
  parseMathState,
  stringifyMathState,
} from '../shared/crashfrog';
import { CrashFrogPhase, CrashFrogRiskConfig, CrashFrogRiskLevel } from 'src/interface/crashfrog';

interface CrashFrogStartGameRequestPayload {
  tuning?: {
    riskConfig?: Partial<CrashFrogRiskConfig>;
    debugAlwaysWin?: boolean;
  };
}

@Injectable()
export class MathEngineService {
  constructor(private rngService: RngService) {}
  private logger = new Logger('MathEngineService');

  async getStartupData(_startUpDataRequest: GetStartupDataRequest): Promise<GetStartupDataResponse> {
    try {
      return {
        mathState: JSON.stringify({ phase: CrashFrogPhase.IDLE }),
        gameData: JSON.stringify({
          kind: 'initialise',
          state: {
            phase: CrashFrogPhase.IDLE,
            balance: 0,
          },
        }),
      };
    } catch (error) {
      const errorMessage = (error as RpcException).message;
      this.logger.error(`An error occurred while preparing startup data: ${errorMessage}`);
      throw new RpcException(errorMessage);
    }
  }

  async executeBetMath(executeBetMathRequest: ExecuteBetMathRequest): Promise<ExecuteBetMathResponse> {
    const requestGameData = JSON.parse(executeBetMathRequest.gameData || '{}') as CrashFrogStartGameRequestPayload;
    const mathState = createInitialMathState(requestGameData.tuning?.riskConfig, requestGameData.tuning?.debugAlwaysWin === true);

    return {
      win: 0,
      gameData: JSON.stringify({
        kind: 'startGame',
        state: {
          phase: CrashFrogPhase.RUNNING,
          balance: 0,
          betAmount: executeBetMathRequest.bet,
          currentJumpIndex: -1,
          currentRowIndex: CRASHFROG_START_ROW_INDEX,
          currentMultiplier: 1,
          totalJumpCount: CRASHFROG_TOTAL_JUMP_COUNT,
          firstChoiceComplete: false,
          cashoutUnlocked: false,
          riskConfig: mathState.riskConfig,
          hasCashedOut: false,
        },
      }),
      cashOut: false,
      mathState: stringifyMathState(mathState),
    };
  }

  async executeStepMath(executeStepMathRequest: ExecuteStepMathRequest): Promise<ExecuteStepMathResponse> {
    const requestGameData = JSON.parse(executeStepMathRequest.gameData || '{}') as {
      action?: string;
      requestedMultiplier?: number;
      requestedRowIndex?: number;
      requestedRiskLevel?: CrashFrogRiskLevel;
      amount?: number;
    };
    const mathState = parseMathState(executeStepMathRequest.mathState);

    if (!mathState) {
      throw new RpcException('Invalid CrashFrog math state.');
    }

    if (requestGameData.action === 'CASHOUT') {
      if (!mathState.cashoutUnlocked) {
        throw new RpcException('CrashFrog cashout is locked until the first jump survives.');
      }

      const requestedMultiplier = Number(requestGameData.requestedMultiplier || mathState.currentMultiplier || 1);
      const amount = Number(requestGameData.amount || 0);
      const finalMultiplier = Math.max(1, Number(requestedMultiplier.toFixed(2)));
      const win = Math.round(amount * finalMultiplier);

      mathState.hasCashedOut = true;
      mathState.settled = true;
      mathState.cashoutMultiplier = finalMultiplier;

      return {
        gameData: JSON.stringify({
          kind: 'cashout',
          settlement: {
            phase: CrashFrogPhase.CASHED_OUT,
            finalMultiplier,
            winAmount: win,
            balance: 0,
          },
        }),
        cashOut: true,
        win,
        mathState: stringifyMathState(mathState),
      };
    }

    const requestedRowIndex = Number(requestGameData.requestedRowIndex);

    if (!Number.isInteger(requestedRowIndex)) {
      throw new RpcException('CrashFrog step request is missing a requestedRowIndex.');
    }

    const requestedRiskLevel = Object.values(CrashFrogRiskLevel).includes(requestGameData.requestedRiskLevel as CrashFrogRiskLevel)
      ? (requestGameData.requestedRiskLevel as CrashFrogRiskLevel)
      : null;

    if (!requestedRiskLevel) {
      throw new RpcException('CrashFrog step request is missing a requestedRiskLevel.');
    }

    const randomValue = await this.rngService.get();
    const stepResult = advanceRound(mathState, requestedRowIndex, requestedRiskLevel, randomValue);

    if (stepResult.reachedCrash) {
      mathState.settled = true;

      return {
        gameData: JSON.stringify({
          kind: 'crash',
          jump: {
            jumpIndex: stepResult.jump.jumpIndex,
            multiplier: stepResult.jump.resolvedMultiplier,
            target: stepResult.jump.target,
            gridPosition: stepResult.jump.gridPosition,
            riskLevel: stepResult.jump.riskLevel,
            survivalChance: stepResult.jump.survivalChance,
            willCrash: stepResult.jump.willCrash,
            isFinalJump: stepResult.jump.isFinalJump,
          },
        }),
        cashOut: false,
        win: 0,
        mathState: stringifyMathState(mathState),
      };
    }

    if (stepResult.reachedMaxWin) {
      const amount = Number(requestGameData.amount || 0);
      const win = Math.round(amount * stepResult.currentMultiplier);
      mathState.settled = true;

      return {
        gameData: JSON.stringify({
          kind: 'maxWin',
          jump: {
            jumpIndex: stepResult.jump.jumpIndex,
            multiplier: stepResult.jump.resolvedMultiplier,
            target: stepResult.jump.target,
            gridPosition: stepResult.jump.gridPosition,
            riskLevel: stepResult.jump.riskLevel,
            survivalChance: stepResult.jump.survivalChance,
            willCrash: stepResult.jump.willCrash,
            isFinalJump: stepResult.jump.isFinalJump,
          },
          settlement: {
            phase: CrashFrogPhase.MAX_WIN,
            finalMultiplier: stepResult.currentMultiplier,
            winAmount: win,
            balance: 0,
          },
        }),
        cashOut: true,
        win,
        mathState: stringifyMathState(mathState),
      };
    }

    return {
      gameData: JSON.stringify({
        kind: 'step',
        state: {
          phase: CrashFrogPhase.RUNNING,
          balance: 0,
          betAmount: Number(requestGameData.amount || 0),
          currentJumpIndex: stepResult.currentJumpIndex,
          currentRowIndex: mathState.currentRowIndex,
          currentMultiplier: stepResult.currentMultiplier,
          totalJumpCount: CRASHFROG_TOTAL_JUMP_COUNT,
          firstChoiceComplete: stepResult.firstChoiceComplete,
          cashoutUnlocked: stepResult.cashoutUnlocked,
          riskConfig: mathState.riskConfig,
          latestJump: {
            jumpIndex: stepResult.jump.jumpIndex,
            multiplier: stepResult.jump.resolvedMultiplier,
            target: stepResult.jump.target,
            gridPosition: stepResult.jump.gridPosition,
            riskLevel: stepResult.jump.riskLevel,
            survivalChance: stepResult.jump.survivalChance,
            willCrash: stepResult.jump.willCrash,
            isFinalJump: stepResult.jump.isFinalJump,
          },
          hasCashedOut: mathState.hasCashedOut,
        },
        jump: {
          jumpIndex: stepResult.jump.jumpIndex,
          multiplier: stepResult.jump.resolvedMultiplier,
          target: stepResult.jump.target,
          gridPosition: stepResult.jump.gridPosition,
          riskLevel: stepResult.jump.riskLevel,
          survivalChance: stepResult.jump.survivalChance,
          willCrash: stepResult.jump.willCrash,
          isFinalJump: stepResult.jump.isFinalJump,
        },
      }),
      cashOut: false,
      win: 0,
      mathState: stringifyMathState(mathState),
    };
  }

  async endGame(endGameData: ExecuteEndGameMathRequest): Promise<ExecuteEndGameMathResponse> {
    this.logger.debug('Received endGameData', endGameData);
    return {
      win: 0,
      gameData: JSON.stringify({ kind: 'endGame' }),
      mathState: JSON.stringify({ phase: CrashFrogPhase.SETTLED }),
    };
  }
}
