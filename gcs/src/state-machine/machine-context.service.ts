import { HttpStatus, Injectable } from '@nestjs/common';
import {
  GameContext,
  GameEvent,
  GameEventType,
  GameState,
  MachineEvent,
  ServiceResponse,
} from '../interface/interface';
import { TransactionalDataService } from './transactional-data.service';
import { CANCEL_BET_SUCCESS } from 'src/exception/grpc-exception.constants';
import { CycleState, WageringState } from '@flutter-global/fsp-platform-proto/dist/v1.0/game-state';
import { ExecuteEndGameMathResponse } from '@flutter-global/fsp-platform-proto/dist/v1.0/math-engine';
import { BET_NOT_PROCESSED_ERROR } from 'src/utils/common.constants';
import { EndGameRequest } from '@flutter-global/fsp-platform-proto/dist/v1.0/game-engine';
import { CriticalMachineContextService } from './critical-machine-context.service';
import { ConfigService } from '@nestjs/config';
import { Configuration, JACKPOT_CONFIG, JackpotConfig } from '../configuration/configuration';

type CrashFrogKind = 'placeBet' | 'startGame' | 'step' | 'cashout' | 'crash' | 'maxWin' | 'initialise' | 'endGame';

@Injectable()
export class MachineContextService {
  constructor(
    private readonly transactionalDataService: TransactionalDataService,
    private readonly criticalMachineContextService: CriticalMachineContextService,
    private readonly configService: ConfigService<Configuration, true>
  ) {}

  updateOpenSessionEvent = (context: GameContext, _: MachineEvent): void => {
    context.round.gameState.type = GameEventType.GAME_SESSION_OPEN_SESSION;
  };

  updatePlayerStartedEvent = (context: GameContext, _: MachineEvent): void => {
    context.round.gameState.type = GameEventType.PLAYER_STARTED;
  };

  updateInitMathEvent = (context: GameContext, _: MachineEvent): void => {
    context.round.gameState.type = GameEventType.MATH_INITIALISED;
  };

  updateBalanceEvent = (context: GameContext, _: MachineEvent): void => {
    context.round.gameState.type = GameEventType.CASINO_BALANCE_ACQUIRED;
  };

  updateCasinoWagerIntentionEvent = (context: GameContext, _: MachineEvent): void => {
    context.round.gameState.type = GameEventType.CASINO_WAGER_INTENTION;
  };

  updateCasinoWagerEvent = (context: GameContext, _: MachineEvent): void => {
    context.round.gameState.type = GameEventType.CASINO_WAGER_EXECUTED;
  };

  updatePlaceBetEvent = (context: GameContext, _: MachineEvent): void => {
    context.round.gameState.type = GameEventType.MATH_BETTED;
  };

  updateStepEvent = (context: GameContext, _: MachineEvent): void => {
    context.round.gameState.type = GameEventType.MATH_STEPPED;
  };

  updateCasinoSettleIntentionEvent = (context: GameContext, _: MachineEvent): void => {
    context.round.gameState.type = GameEventType.CASINO_ENDWAGER_INTENTION;
  };

  updateCasinoSettleEvent = (context: GameContext, _: MachineEvent): void => {
    context.round.gameState.type = GameEventType.CASINO_ENDWAGER_EXECUTED;
  };

  updateSettleBetEvent = (context: GameContext, _: MachineEvent): void => {
    context.round.gameState.type = GameEventType.CLIENT_BALANCE_UPDATED;
  };

  updateReadyEvent = (context: GameContext, _: MachineEvent): void => {
    context.round.gameState.type = GameEventType.GAME_SESSION_READY_FOR_BET;
  };

  updateCancelBetIntentionEvent = (context: GameContext, _: MachineEvent): void => {
    context.round.gameState.type = GameEventType.CASINO_CANCELWAGER_INTENTION;
  };

  updateCancelBetEvent = (context: GameContext, _: MachineEvent): void => {
    context.round.gameState.type = GameEventType.CASINO_CANCELWAGER_EXECUTED;
  };

  updateBetErrorEvent = (context: GameContext, event: MachineEvent): void => {
    context.round.gameState.type = GameEventType.MATH_BET_FAILED;

    this.transactionalDataService.updateFailedBetTransactionalData(context, event);
  };

  updateSettleErrorEvent = (context: GameContext, _: MachineEvent): void => {
    context.round.gameState.type = GameEventType.CASINO_ENDWAGER_FAILED;
  };

  updateStepErrorEvent = (context: GameContext, _: MachineEvent): void => {
    context.round.gameState.type = GameEventType.MATH_STEP_FAILED;
  };

  updateRoundOverEvent = (context: GameContext, _: MachineEvent): void => {
    context.round.gameState.type = GameEventType.GAME_SESSION_ROUND_OVER;
  };

  updateJackpotContributionIntentEvent = (context: GameContext, _: MachineEvent): void => {
    context.round.gameState.type = GameEventType.JACKPOT_CONTRIBUTION_INTENTION;
  };

  updateJackpotContributionEvent = (context: GameContext, _: MachineEvent): void => {
    context.round.gameState.type = GameEventType.JACKPOT_CONTRIBUTED;
  };

  /**
   * Set of methods used to update the game data in the context of the round.
   */

  updateJackpotWinPlaceholder = (context: GameContext, event: MachineEvent): void => {
    this.criticalMachineContextService.updateJackpotWinPlaceholder(context, event);
  };

  updateMachineState = (context: GameContext, state: keyof typeof GameState): void => {
    const MAPPING_INDEX = state;

    context.round.gameState.fsmState = GameState[MAPPING_INDEX];
  };

  updateWageringState = (context: GameContext, state: WageringState): void => {
    context.round.wageringState = WageringState[state] as unknown as WageringState;
  };

  updateCycleState = (context: GameContext, state: CycleState): void => {
    context.round.cycleState = CycleState[state] as unknown as CycleState;
  };

  updateRoundMath = (context: GameContext, event: MachineEvent): void => {
    const eventData = event.data as ServiceResponse;

    context.round.gameState.cashOut = eventData?.cashOut;
    context.round.gameDataToClient = eventData.gameData;
    context.round.gameState.mathState = eventData.mathState;

    if (this.configService.get<JackpotConfig>(JACKPOT_CONFIG).isJackpotGame) {
      this.criticalMachineContextService.updateJackpotMathResult(context, event);
    }
  };

  updateWins = (context: GameContext, event: MachineEvent): void => {
    this.criticalMachineContextService.updateRoundWins(context, event);
  };

  updateJackpotWin = (context: GameContext, event: MachineEvent): void => {
    this.criticalMachineContextService.updateJackpotWinAmount(context, event);
  };

  updateEndGameData = (context: GameContext, event: MachineEvent): void => {
    const eventData = event.data as ExecuteEndGameMathResponse;

    context.round.gameDataToClient = eventData.gameData;
    context.round.gameState.mathState = eventData.mathState;

    this.criticalMachineContextService.updateRoundWins(context, event);
  };

  updateRoundCredits = (context: GameContext, event: MachineEvent): void => {
    const eventData = event.data as ServiceResponse;

    this.criticalMachineContextService.updateCredits(context, eventData);
  };

  updatePlaceBetIntent = (context: GameContext, event: MachineEvent): void => {
    this.updateCasinoWagerIntentionEvent(context, event);
    this.updateWageringState(context, WageringState.Open);
    this.updateCycleState(context, CycleState.CycleBusy);
    this.transactionalDataService.updateBetIntentTransactionalData(context, event);
    this.criticalMachineContextService.updateBetAmount(context);
  };

  updatePlaceBetResponse = (context: GameContext, event: MachineEvent): void => {
    const eventData = event.data as ServiceResponse;

    this.updateCasinoWagerEvent(context, event);
    this.updateWageringState(context, WageringState.Open);
    this.updateCycleState(context, CycleState.CycleBusy);
    this.criticalMachineContextService.updateCredits(context, eventData);
    this.transactionalDataService.updateBetTransactionalData(context, event);

    context.round.gameDataToClient = JSON.stringify({
      kind: 'placeBet',
      state: {
        phase: 'BET_PLACED',
        balance: Number(eventData.balance?.balance || 0),
        betAmount: Number(context.round.gameState.betAmount || 0),
        canCancel: true,
      },
    });
  };

  updateSettleBetIntent = (context: GameContext, event: MachineEvent): void => {
    this.updateCasinoSettleIntentionEvent(context, event);
    this.updateCycleState(context, CycleState.CycleBusy);
    this.transactionalDataService.updateSettleIntentTransactionalData(context, event);
  };

  updateSettleBetResponse = (context: GameContext, event: MachineEvent): void => {
    const isEndGameEvent = 'sessionId' in (context?.payload as EndGameRequest);
    const isFinalSettlement =
      context.round.transactionalData?.isFinalTransaction === true || context.round.gameState.cashOut || isEndGameEvent;
    const cycleState = isFinalSettlement ? CycleState.CycleClosed : CycleState.CycleBusy;
    const wageringState = isFinalSettlement ? WageringState.Closed : WageringState.Open;

    this.criticalMachineContextService.updateCredits(context, event.data as ServiceResponse);

    this.updateCasinoSettleEvent(context, event);
    this.updateCycleState(context, cycleState);
    this.updateWageringState(context, wageringState);

    this.transactionalDataService.updateSettleResponseTransactionalData(context, event);
  };

  updateCancelBetIntent = (context: GameContext, event: MachineEvent): void => {
    this.updateCancelBetIntentionEvent(context, event);
    this.updateWageringState(context, WageringState.Voiding);
    this.updateCycleState(context, CycleState.CycleBusy);
    this.transactionalDataService.updateCancelBetIntentTransactionalData(context, event);
  };

  updateCancelBetResponse = (context: GameContext, event: MachineEvent): void => {
    const eventData = event.data as ServiceResponse;

    this.updateCancelBetEvent(context, event);
    this.updateWageringState(context, WageringState.Voided);
    this.updateCycleState(context, CycleState.CycleOpen);
    this.transactionalDataService.updateCancelResponseTransactionalData(context, event);

    this.criticalMachineContextService.updateCredits(context, eventData);

    context.round.gameDataToClient = JSON.stringify({
      kind: 'initialise',
      state: {
        phase: 'IDLE',
        balance: Number(eventData.balance?.balance || 0),
      },
    });

    context.error = {
      name: 'CancelBetSuccess',
      message: CANCEL_BET_SUCCESS,
      errorMessage: BET_NOT_PROCESSED_ERROR,
      errorCode: HttpStatus.UNPROCESSABLE_ENTITY,
    };
  };

  updateJackpotContributionIntent = (context: GameContext, event: MachineEvent): void => {
    this.updateJackpotContributionIntentEvent(context, event);
    this.updateCycleState(context, CycleState.CycleBusy);
  };

  updateJackpotContributionResponse = (context: GameContext, event: MachineEvent): void => {
    this.updateJackpotContributionEvent(context, event);
    this.updateJackpotWinPlaceholder(context, event);
  };

  updateJackpotSettledPools = (context: GameContext, _event: MachineEvent): void => {
    const jackpotState = context.round.jackpotStateData;

    if (jackpotState?.shouldSettleJackpot) {
      jackpotState?.winResult.forEach(winResult => {
        winResult.isSettled = true;
      });
    }
  };

  closeCycle = (context: GameContext, _: MachineEvent): void => {
    this.updateCycleState(context, CycleState.CycleClosed);
  };

  voidCycleOnBetError = (context: GameContext, event: MachineEvent): void => {
    this.updateBetErrorEvent(context, event);
  };

  setRoundPendingStateOff = (context: GameContext, _event: MachineEvent): void => {
    context.round.gameState.isPending = false;
  };

  setRoundPendingStateOn = (context: GameContext, _event: MachineEvent): void => {
    context.round.gameState.isPending = true;
  };

  setRoundVoided = (context: GameContext, _event: MachineEvent): void => {
    context.round.wageringState = WageringState.Voided;
  };

  /**
   * Conditional methods for context manipulation
   */
  isCashout = (context: GameContext, event: GameEvent): boolean => {
    const cashOut = event.data?.cashOut || context.round.gameState.cashOut;
    return !!cashOut;
  };

  isEndGameWithUnsettledBet = (context: GameContext, event: MachineEvent): boolean => {
    const wageringState = context.round.wageringState;

    return this.criticalMachineContextService.cycleHasUnsettledBet(event, wageringState);
  };

  isServerError = (_: GameContext, event: GameEvent): boolean => {
    return [500].includes(event.data?.error?.errorCode);
  };

  isCashoutWithBet = (context: GameContext, event: GameEvent): boolean => {
    const cashOut: boolean = event.data.cashOut;
    const pendingRound: boolean = context.round.gameState.isPending as boolean;

    return cashOut && pendingRound;
  };

  isCashoutNoBet = (context: GameContext, event: GameEvent): boolean => {
    const cashOut = event.data.cashOut;
    const pendingRound = context.round.gameState.isPending;

    return cashOut && !pendingRound;
  };

  private getCrashFrogKind(event: MachineEvent): CrashFrogKind | undefined {
    const gameData = (event.data as ServiceResponse | undefined)?.gameData;

    if (!gameData) {
      return undefined;
    }

    try {
      return JSON.parse(gameData).kind as CrashFrogKind | undefined;
    } catch {
      return undefined;
    }
  }

  isCrashFrogStepSettlement = (_context: GameContext, event: MachineEvent): boolean => {
    return ['cashout', 'crash', 'maxWin'].includes(this.getCrashFrogKind(event) || '');
  };

  isCrashFrogRoundRunning = (_context: GameContext, event: MachineEvent): boolean => {
    return ['startGame', 'step'].includes(this.getCrashFrogKind(event) || '');
  };

  isCrashFrogFinalSettlement = (_context: GameContext, event: MachineEvent): boolean => {
    return ['cashout', 'crash', 'maxWin'].includes(this.getCrashFrogKind(event) || '');
  };

  get isJackpotGame(): boolean {
    return this.configService.get<JackpotConfig>(JACKPOT_CONFIG).isJackpotGame;
  }
}
