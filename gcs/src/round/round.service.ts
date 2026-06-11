import { Inject, Injectable } from '@nestjs/common';
import {
  GameMachineCreator,
  GameStateContext,
  GameStateObject,
  GcsErrorResponse,
  PlaceBetRequest,
  SettleBetRequest,
  StepDrawRequest,
  StepRequestDto,
  GameState,
  ClientEventResponse,
  CancelBetRequest,
  GameRequestWithResponsePayload,
} from '../interface/interface';
import { StateManagerService } from '../state-manager/state-manager.service';
import { tap, map, catchError, throwError, Observable } from 'rxjs';
import { MACHINE_FACTORY } from '../utils/common.constants';
import { CONFIG_FETCH_FAILED, NO_ROUND, NOT_FOUND } from '../exception/grpc-exception.constants';
import {
  prepareRoundResponse,
  validateSessionId,
  validateEntityExistence,
  parseObject,
  convertRoundStateToContext,
  preparePlaceBetResponse,
  prepareCancelBetResponse,
  prepareStepDrawResponse,
  prepareEndGameResponse,
  delayedValue,
  stringifyObject,
  convertGameConfiguration,
  formatRpcError,
  prepareInitialJackpotStateObject,
} from '../utils/helper-functions';
import {
  GetGameSessionStateResponse,
  FindBySessionStateRequest,
  WageringState,
  CycleState,
  TransitionInitiator,
} from '@flutter-global/fsp-platform-proto/dist/v1.0/game-state';
import { CancelResponse } from '@flutter-global/fsp-platform-proto/dist/v1.0/wagering';
import { EndGameRequest } from '@flutter-global/fsp-platform-proto/dist/v1.0/game-engine';
import {
  GetStartupDataRequest,
  ExecuteStepMathRequest,
  ExecuteEndGameMathResponse,
} from '@flutter-global/fsp-platform-proto/dist/v1.0/math-engine';
import { CustomInternalError, CustomNotFoundError } from '@flutter-global/fsp-core-common/dist/utils/errors/grpc-error';
import { RpcException } from '@nestjs/microservices';
import { SessionManagerService } from 'src/session-manager/session-manager.service';
import { Configuration, JACKPOT_CONFIG, JackpotConfig } from '../configuration/configuration';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class RoundService {
  constructor(
    private readonly stateManagerService: StateManagerService,
    private readonly sessionManagerService: SessionManagerService,
    private readonly configService: ConfigService<Configuration, true>,
    @Inject(MACHINE_FACTORY) private createGameMachine: GameMachineCreator
  ) {}

  async startRoundObservable(
    requestData: GameRequestWithResponsePayload,
    round: GameStateContext
  ): Promise<Observable<ClientEventResponse | GcsErrorResponse>> {
    if (!round) throw new RpcException(CustomInternalError(NO_ROUND));

    const sessionId = round.sessionId ?? '';

    await this.checkSessionAvailability(sessionId);

    const lastRound = await this.getLastState(sessionId);

    let gameConfig: { [key: string]: string } | undefined;

    if (lastRound) {
      this.bumpRoundId(round, lastRound);
      round.gameState.gameConfig = lastRound.gameState.gameConfig;
      gameConfig = lastRound.gameState.gameConfig;
      round.transitionNumber = -1;
      round.gameState.fsmState = lastRound.gameState.fsmState;
    }

    if (lastRound && !this.roundIsOver(lastRound) && !this.roundIsVoided(lastRound)) {
      round = lastRound;
    }
    if (!lastRound) {
      const sessionConfigResponse = await this.sessionManagerService.findSessionConfigurationsBySessionId(sessionId);

      gameConfig = convertGameConfiguration(sessionConfigResponse.gameConfigurationStudio);

      round.gameState.gameConfig = gameConfig;
    }

    if (!gameConfig || !Object.keys(gameConfig).length)
      throw new RpcException(CustomInternalError(CONFIG_FETCH_FAILED));

    if (this.configService.get<JackpotConfig>(JACKPOT_CONFIG).isJackpotGame && !round.jackpotStateData) {
      round.jackpotStateData = prepareInitialJackpotStateObject(gameConfig);
    }

    const startUpDataPayload: GetStartupDataRequest = {
      mathState: lastRound?.gameState.mathState ?? '{}',
      gameData: requestData.gameData as string,
      configuration: gameConfig,
      gameId: requestData.gameId,
      currencyCode: requestData.currencyCode,
      gameVersion: requestData.gameVersion,
    };

    this.bindRequestDataToContext(round, stringifyObject(requestData));

    const machine = this.createGameMachine(round, startUpDataPayload);

    return machine.sendEvent({ type: 'START' }).pipe(
      catchError(error => {
        setTimeout(machine.stop, 200);
        return throwError(() => error);
      }),
      map(prepareRoundResponse),
      tap((): void => {
        return machine.stop();
      })
    );
  }

  async placeBetObservable(placeBetData: PlaceBetRequest): Promise<Observable<ClientEventResponse | GcsErrorResponse>> {
    const { sessionId, betData, gameData } = placeBetData;

    const round = await this.getLastState(sessionId);

    if (!round) throw new RpcException(CustomNotFoundError(NO_ROUND));

    this.bindRequestDataToContext(round, gameData);

    const machine = this.createGameMachine(round, {
      ...betData,
      gameVersion: placeBetData.gameVersion,
      gameId: placeBetData.gameId,
      currencyCode: placeBetData.currencyCode,
    });

    return machine.sendEvent({ type: 'BET' }).pipe(
      catchError(error => {
        setTimeout(machine.stop, 200);
        return throwError(() => error);
      }),
      map(preparePlaceBetResponse),
      tap((): void => {
        return machine.stop();
      })
    );
  }

  async startGameObservable(
    requestData: GameRequestWithResponsePayload
  ): Promise<Observable<ClientEventResponse | GcsErrorResponse>> {
    const round = await this.getLastState(requestData.sessionId);

    if (!round) throw new RpcException(CustomNotFoundError(NO_ROUND));

    this.bindRequestDataToContext(round, stringifyObject(requestData));

    const machine = this.createGameMachine(round, {
      amount: (round.gameState.betAmount || '0').toString(),
      gameData: stringifyObject(requestData),
      mathState: round.gameState.mathState || '{}',
      gameVersion: requestData.gameVersion,
      gameId: requestData.gameId,
      currencyCode: requestData.currencyCode,
    });

    return machine.sendEvent({ type: 'START_GAME' }).pipe(
      catchError(error => {
        setTimeout(machine.stop, 200);
        return throwError(() => error);
      }),
      map(preparePlaceBetResponse),
      tap((): void => {
        return machine.stop();
      })
    );
  }

  async settleBetObservable(
    settleBetData: SettleBetRequest
  ): Promise<Observable<ClientEventResponse | GcsErrorResponse>> {
    const { sessionId, gameDataFromClient } = settleBetData;

    const round = await this.getLastState(sessionId);

    if (!round) throw new RpcException(CustomNotFoundError(NO_ROUND));

    this.bindRequestDataToContext(round, gameDataFromClient);

    const machine = this.createGameMachine(round, settleBetData);

    return machine.sendEvent({ type: 'RETRY' }).pipe(
      catchError(error => {
        setTimeout(machine.stop, 200);
        return throwError(() => error);
      }),
      map(preparePlaceBetResponse),
      tap((): void => {
        return machine.stop();
      })
    );
  }

  async cancelBetObservable(cancelBetData: CancelBetRequest): Promise<Observable<CancelResponse | GcsErrorResponse>> {
    const { sessionId, gameDataFromClient } = cancelBetData;

    const round = await this.getLastState(sessionId);

    if (!round) throw new RpcException(CustomNotFoundError(NO_ROUND));

    this.bindRequestDataToContext(round, gameDataFromClient);

    const machine = this.createGameMachine(round, cancelBetData);

    return machine.sendEvent({ type: 'CANCEL' }).pipe(
      catchError(error => {
        setTimeout(machine.stop, 200);
        return throwError(() => error);
      }),
      map(prepareCancelBetResponse),
      tap((): void => {
        return machine.stop();
      })
    );
  }

  async cashoutObservable(
    requestData: GameRequestWithResponsePayload
  ): Promise<Observable<ClientEventResponse | GcsErrorResponse>> {
    const round = await this.getLastState(requestData.sessionId);

    if (!round) throw new RpcException(CustomNotFoundError(NO_ROUND));

    this.bindRequestDataToContext(round, stringifyObject(requestData));

    const machine = this.createGameMachine(round, {
      gameData: stringifyObject({
        ...requestData,
        amount: Number(round.gameState.betAmount || 0),
      }),
      mathState: round.gameState.mathState || '{}',
      gameVersion: requestData.gameVersion,
      gameId: requestData.gameId,
      currencyCode: requestData.currencyCode,
    });

    return machine.sendEvent({ type: 'STEP' }).pipe(
      catchError(error => {
        setTimeout(machine.stop, 200);
        return throwError(() => error);
      }),
      map(prepareStepDrawResponse),
      tap((): void => {
        return machine.stop();
      })
    );
  }

  async stepDrawObservable(stepDrawData: StepDrawRequest): Promise<Observable<ClientEventResponse | GcsErrorResponse>> {
    const { sessionId, stepData, gameData } = stepDrawData;

    const round = await this.getLastState(sessionId);

    if (!round) throw new RpcException(CustomNotFoundError(NO_ROUND));

    this.bindRequestDataToContext(round, gameData);

    const rawStepData = stepData ? parseObject<StepRequestDto>(stepData) : undefined;
    const stepDataPayload: ExecuteStepMathRequest = rawStepData
      ? ({
          gameData: rawStepData.gameData,
          mathState: rawStepData.mathState ?? round.gameState.mathState ?? '{}',
        } as ExecuteStepMathRequest)
      : ({
          gameData: stringifyObject(stepDrawData),
          mathState: round.gameState.mathState ?? '{}',
        } as ExecuteStepMathRequest);
    stepDataPayload.gameVersion = stepDrawData.gameVersion;
    stepDataPayload.gameId = stepDrawData.gameId;
    stepDataPayload.currencyCode = stepDrawData.currencyCode;

    const machine = this.createGameMachine(round, stepDataPayload);

    return machine.sendEvent({ type: 'STEP' }).pipe(
      catchError(error => {
        setTimeout(machine.stop, 200);
        return throwError(() => error);
      }),
      map(prepareStepDrawResponse),
      tap((): void => {
        return machine.stop();
      })
    );
  }

  async endGameObservable(endGameData: EndGameRequest): Promise<Observable<unknown>> {
    const { sessionId } = endGameData;

    validateSessionId(sessionId);

    const round = await this.getLastState(sessionId);

    if (!round) throw new RpcException(CustomNotFoundError(NO_ROUND));

    this.bindRequestDataToContext(round, stringifyObject(endGameData));

    this.bindCycleCheckerInitiator(round);

    const machine = this.createGameMachine(round, endGameData);

    return machine.sendEvent({ type: 'END' }).pipe(
      catchError(error => {
        setTimeout(machine.stop, 200);
        return throwError(() => error);
      }),
      map(prepareEndGameResponse),
      tap((): void => {
        return machine.stop();
      })
    );
  }

  async endGame(endGameData: EndGameRequest): Promise<Observable<ExecuteEndGameMathResponse>> {
    try {
      return (await delayedValue(this.endGameObservable(endGameData), 0)) as Observable<ExecuteEndGameMathResponse>;
    } catch (err: unknown) {
      const formattedError = formatRpcError(err);
      throw new RpcException({ code: formattedError.code, message: formattedError.message });
    }
  }

  async getSessionAndRound(
    sessionId: string,
    validateRound?: boolean
  ): Promise<{ round: GetGameSessionStateResponse }> {
    const round = await this.stateManagerService.findLastStateBySessionId({ sessionId });
    if (validateRound) {
      validateEntityExistence(round, NOT_FOUND);
    }

    await this.checkSessionAvailability(sessionId, round);
    return { round };
  }

  async checkSessionAvailability(sessionId: string, round?: GetGameSessionStateResponse): Promise<void> {
    const existingRound = round ?? (await this.stateManagerService.findLastStateBySessionId({ sessionId }));

    if (existingRound.error?.errorCode === 404 || existingRound.error?.errorCode === 5) return;

    if (
      (parseObject<GameStateObject>(existingRound.gameState?.gameState).fsmState as GameState) === GameState.gameOver
    ) {
      throw new RpcException(CustomNotFoundError(NOT_FOUND));
    }
  }

  async getLastState(sessionId: string): Promise<GameStateContext | undefined> {
    const fetchedRound = await this.fetchLastRound(sessionId);

    if (!fetchedRound) throw new RpcException(CustomNotFoundError(NOT_FOUND));

    const lastRound = convertRoundStateToContext(fetchedRound?.gameState);

    return lastRound;
  }

  async fetchLastRound(sessionId: string): Promise<GetGameSessionStateResponse | undefined> {
    const findBySessionRequest: FindBySessionStateRequest = { sessionId };

    const lastRound = await this.stateManagerService.findLastStateBySessionId(findBySessionRequest);

    return lastRound;
  }

  bumpRoundId(newRound: GameStateContext, lastRound: GameStateContext): void {
    newRound.gameState.roundId = lastRound.gameState.roundId + 1;
  }

  roundIsOver(lastRoundContext: GameStateContext): boolean {
    return (
      lastRoundContext.gameState.fsmState === GameState.roundOver ||
      lastRoundContext.cycleState === CycleState.CycleClosed
    );
  }

  roundIsVoided(lastRoundContext: GameStateContext): boolean {
    return lastRoundContext.wageringState === WageringState.Voided;
  }

  async setPayloadConfiguration(payload: GetStartupDataRequest, gameConfig: { [key: string]: string }): Promise<void> {
    payload.configuration = gameConfig as unknown as { [key: string]: string };
  }

  bindRequestDataToContext(round: GameStateContext, payload: string): void {
    round.gameDataFromClient = payload;
  }

  bindCycleCheckerInitiator(round: GameStateContext): void {
    round.transitionInitiator = TransitionInitiator.CycleChecker;
  }
}
