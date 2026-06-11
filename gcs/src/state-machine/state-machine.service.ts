import { Inject, Injectable } from '@nestjs/common';
import {
  GameContext,
  GcsErrorResponse,
  MachineEvent,
  GameState,
  ClientEventResponse,
  TransactionDescription,
  GameStateContext,
} from '../interface/interface';
import { StateManagerService } from '../state-manager/state-manager.service';
import {
  buildLoggingContext,
  cycleStorageLogMessage,
  handleCatchErrorResponse,
  stringifyObject,
} from '../utils/helper-functions';
import {
  CycleState,
  StoreGameSessionStateRequest,
  WageringState,
} from '@flutter-global/fsp-platform-proto/dist/v1.0/game-state';
import { MathService } from '../math-engine/math.service';
import {
  BalanceResponse,
  BetRequest,
  BetResponse,
  SettleResponse,
} from '@flutter-global/fsp-platform-proto/dist/v1.0/wagering';
import { CasinoService } from '../casino/casino.service';
import {
  GetStartupDataRequest,
  ExecuteBetMathRequest,
  ExecuteBetMathResponse,
  ExecuteStepMathRequest,
  ExecuteStepMathResponse,
  ExecuteEndGameMathResponse,
  GetStartupDataResponse,
  ExecuteEndGameMathRequest,
} from '@flutter-global/fsp-platform-proto/dist/v1.0/math-engine';
import { CoreLogger } from '@flutter-global/fsp-core-common';
import { prepareResponseObject } from 'src/utils/critical-helper-functions';
import { JackpotEngineService } from '../jackpot-engine/jackpot-engine.service';
import { RecordBetResponse } from '@flutter-global/fsp-core-common/dist/interfaces/proto/v1.0/jackpot-engine';
import { EndGameRequest } from '@flutter-global/fsp-platform-proto/dist/v1.0/game-engine';

@Injectable()
export class StateMachineService {
  constructor(
    private readonly stateManagerService: StateManagerService,
    private readonly mathService: MathService,
    private readonly casinoService: CasinoService,
    @Inject('CORE_LOGGER') private readonly logger: CoreLogger,
    private readonly jackpotEngine: JackpotEngineService
  ) {}

  /**
   *
   * @param context GameContext containing the round and session data.
   * @returns StartUpDataResponse containing the startup data from the math service.
   */
  initMath = async (context: GameContext): Promise<GetStartupDataResponse> => {
    const loggingContext = buildLoggingContext(context);
    this.logger.trace(
      'Reached initMath step - initMath() method of StateMachineService class successfully invoked.',
      loggingContext
    );
    return this.mathService.getStartupData(context.payload as GetStartupDataRequest, context.round.sessionId);
  };

  /**
   *
   * @param context GameContext containing the round and session data.
   * @returns BalanceResponse containing the balance data from the casino service.
   */
  balance = async (context: GameContext): Promise<BalanceResponse> => {
    const loggingContext = buildLoggingContext(context);
    this.logger.trace(
      'Reached balance step - balance() method of StateMachineService class successfully invoked.',
      loggingContext
    );
    return this.casinoService.balance(context);
  };

  /**
   *
   * @param context GameContext containing the round and session data.
   * @returns BetResponse containing the bet data from the casino service.
   */
  placeBet = async (context: GameContext): Promise<BetResponse> => {
    const loggingContext = buildLoggingContext(context);
    this.logger.trace(
      'Reached placeBet step - placeBet() method of StateMachineService class successfully invoked.',
      loggingContext
    );
    return this.casinoService.wager(context);
  };

  /**
   *
   * @param context GameContext containing the round and session data.
   * @returns ExecuteBetMathResponse containing the bet data from the math service.
   */
  betDraw = async (context: GameContext): Promise<ExecuteBetMathResponse> => {
    const loggingContext = buildLoggingContext(context);
    this.logger.trace(
      'Reached betDraw step - betDraw() method of StateMachineService class successfully invoked.',
      loggingContext
    );
    const payload = {
      ...context.payload,
      bet: parseInt((context.payload as unknown as BetRequest).amount),
    } as ExecuteBetMathRequest;

    if (context.round.gameState.mathState) payload.mathState = context.round.gameState.mathState;

    return this.mathService.bet(payload, context.round.sessionId);
  };

  /**
   *
   * @param context GameContext containing the round and session data.
   * @returns ExecuteStepMathResponse containing the step data from the math service.
   */
  stepDraw = async (context: GameContext): Promise<ExecuteStepMathResponse> => {
    const loggingContext = buildLoggingContext(context);
    this.logger.trace(
      'Reached stepDraw step - stepDraw() method of StateMachineService class successfully invoked.',
      loggingContext
    );
    const payload = {
      ...context.payload,
    } as ExecuteStepMathRequest;

    if (context.round.gameState.mathState) payload.mathState = context.round.gameState.mathState;

    return this.mathService.step(payload, context.round.sessionId);
  };

  /**
   *
   * @param context GameContext containing the round and session data.
   * @returns SettleResponse containing the settle data from the casino service.
   */
  settleBet = async (context: GameContext, event: MachineEvent): Promise<SettleResponse> => {
    const loggingContext = buildLoggingContext(context);
    this.logger.trace(
      'Reached settleBet step - settleBet() method of StateMachineService class successfully invoked.',
      loggingContext
    );

    return this.casinoService.endWager(context, event);
  };

  /**
   *
   * @param context GameContext containing the round and session data.
   * @returns BetResponse containing the cancel data from the casino service.
   */
  cancelBet = async (context: GameContext): Promise<BetResponse> => {
    const loggingContext = buildLoggingContext(context);
    this.logger.trace(
      'Reached cancelBet step - cancelBet() method of StateMachineService class successfully invoked.',
      loggingContext
    );
    return this.casinoService.cancel(context);
  };

  /**
   *
   * @param context GameContext containing the round and session data.
   * @returns EndGameResponse containing the end game data from the math service.
   */
  endGame = async (context: GameContext): Promise<ExecuteEndGameMathResponse> => {
    const loggingContext = buildLoggingContext(context);
    this.logger.trace(
      'Reached endGame step - endGame() method of StateMachineService class successfully invoked.',
      loggingContext
    );
    const sessionId = context.round.sessionId;

    const engineEndGameRequest: EndGameRequest = context.payload as unknown as EndGameRequest;
    const endGameRequest: ExecuteEndGameMathRequest = {
      mathState: context.round.gameState.mathState as string,
      gameId: engineEndGameRequest.gameId,
      gameVersion: engineEndGameRequest.gameVersion,
      currencyCode: engineEndGameRequest.currencyCode,
    };

    return this.mathService.endGame(endGameRequest, sessionId);
  };

  createStateTransition = async (context: GameContext): Promise<void> => {
    context.round.transitionNumber = context.round.transitionNumber + 1;

    const updatedRound = {
      gameSessionState: {
        ...context.round,
        gameState: stringifyObject(context.round.gameState),
        jackpotStateData: stringifyObject(context.round.jackpotStateData),
      },
    } as StoreGameSessionStateRequest;

    cycleStorageLogMessage(
      this.logger,
      { round: context.round, stored: context.stored },
      GameState[context.round.gameState.fsmState as GameState]
    );

    try {
      await this.stateManagerService.createRound(
        updatedRound,
        context.stored,
        context.round.gameState.fsmState as number
      );
    } catch (error) {
      return handleCatchErrorResponse(error, this.logger, 'StateMachineService.createStateTransition');
    }
  };

  setCycleStateOnLastState(round: GameStateContext, action: keyof typeof GameState): CycleState | null {
    const voidedState = WageringState[WageringState.Voided] as unknown as WageringState;
    const closedState = WageringState[WageringState.Closed] as unknown as WageringState;

    const isBetErrorLastState = action === 'betError';
    const isSettlmentLastState =
      [voidedState, closedState].includes(round.wageringState) &&
      round.transactionalData?.transactionDescription === TransactionDescription.SETTLEMENT_FULFILLED;

    if (isBetErrorLastState || isSettlmentLastState) {
      return CycleState.CycleClosed;
    }

    return null;
  }

  /**
   *
   * @param context GameContext containing the round and session data.
   * @param value The value to be saved in the round data.
   */
  async saveRoundData(context: GameContext, _: MachineEvent, value: keyof typeof GameState): Promise<void> {
    const { round } = context;

    const cycleState = this.setCycleStateOnLastState(round, value);

    const MAPPING_INDEX = value;

    round.gameState.fsmState = GameState[MAPPING_INDEX];
    round.transitionNumber += 1;

    const updatedRound: StoreGameSessionStateRequest = {
      gameSessionState: {
        sessionId: round.sessionId,
        gameId: round.gameId,
        cycleId: round.cycleId,
        gameDataToClient: round.gameDataToClient,
        gameState: stringifyObject(round.gameState),
        gameDataFromClient: round.gameDataFromClient,
        transitionNumber: round.transitionNumber,
        cycleState: cycleState ?? round.cycleState,
        wageringState: round.wageringState,
        transitionInitiator: round.transitionInitiator,
        transactionalData: undefined,
        playMode: round.playMode,
        jackpotStateData: stringifyObject(round.jackpotStateData),
      },
    };

    cycleStorageLogMessage(this.logger, { round, stored: context.stored }, value);

    await this.stateManagerService.createRound(
      updatedRound,
      context.stored,
      context.round.gameState.fsmState as number
    );
  }

  /**
   *
   * @param context GameContext containing the round and session data.
   * @returns ClientEventResponse containing the payload data.
   */
  prepareResponse = (context: GameContext, event: MachineEvent): ClientEventResponse | GcsErrorResponse => {
    const { round } = context;
    const gcsErrorResponse = (event.data as GcsErrorResponse).error;

    if (gcsErrorResponse) {
      return { error: gcsErrorResponse };
    }

    const response = prepareResponseObject(round);

    return response;
  };

  recordJackpotBet = (context: GameContext): Promise<RecordBetResponse> => {
    const loggingContext = buildLoggingContext(context);
    this.logger.trace(
      'Reached recordJackpotBet step - recordJackpotBet() method of StateMachineService class successfully invoked.',
      loggingContext
    );

    return this.jackpotEngine.recordBet(context);
  };
}
