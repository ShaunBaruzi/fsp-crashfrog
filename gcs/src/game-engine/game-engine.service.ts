import { Injectable } from '@nestjs/common';
import { RoundService } from '../round/round.service';
import { lastValueFrom } from 'rxjs';
import {
  BetGameDataResponse,
  GameRequestWithResponsePayload,
  GameStateContext,
  GcsErrorResponse,
  SettleBetResponse,
  StartGameDataResponse,
} from '../interface/interface';
import {
  convertToTimestamp,
  generateCycleId,
  parseObject,
  prepareNewGameStateObject,
  preparePlaceBetPayload,
  prepareSettleBetPayload,
  prepareStepDrawPayload,
  stringifyObject,
} from '../utils/helper-functions';
import { GameActionDataResponse, GameActionData } from '@flutter-global/fsp-platform-proto/dist/v1.0/game-engine';
import { CancelResponse } from '@flutter-global/fsp-platform-proto/dist/v1.0/wagering';
import { MetadataStorage } from 'src/metadata-storage/metadata-storage.service';
import {
  CycleState,
  TransitionInitiator,
  WageringState,
} from '@flutter-global/fsp-platform-proto/dist/v1.0/game-state';
import { MetadataOptions } from '@grpc/grpc-js';
import { ExecuteStepMathResponse } from '@flutter-global/fsp-platform-proto/dist/v1.0/math-engine';

@Injectable()
export class GameEngineService {
  constructor(
    private readonly roundService: RoundService,
    private readonly metadataStorage: MetadataStorage
  ) {}

  async initEvent(data: GameActionData): Promise<GameActionDataResponse> {
    const gameRequestPayload = this.buildAndParseGameRequestPayload(data);

    const response = await lastValueFrom(
      await this.roundService.startRoundObservable(
        gameRequestPayload,
        this.prepareNewRound(gameRequestPayload, gameRequestPayload.sessionId, data.gameId)
      )
    );

    const gcsErrorResponse = response as GcsErrorResponse;
    const roundResponse = response as StartGameDataResponse;

    if (gcsErrorResponse.error) {
      return gcsErrorResponse;
    }

    return {
      gameActionData: {
        ...data,
        gameData: typeof roundResponse === 'string' ? roundResponse : stringifyObject(roundResponse),
      },
    };
  }

  async placeBetEvent(data: GameActionData): Promise<GameActionDataResponse> {
    const payload = this.buildAndParseGameRequestPayload(data);

    const response = await lastValueFrom(await this.roundService.placeBetObservable(preparePlaceBetPayload(payload)));

    const gcsErrorResponse = response as GcsErrorResponse;
    const placeBetResponse = response as BetGameDataResponse;

    if (gcsErrorResponse.error) {
      return gcsErrorResponse;
    }

    return {
      gameActionData: {
        ...data,
        gameData: typeof placeBetResponse === 'string' ? placeBetResponse : stringifyObject(placeBetResponse),
      },
    };
  }

  async startGameEvent(data: GameActionData): Promise<GameActionDataResponse> {
    const payload = this.buildAndParseGameRequestPayload(data);

    const response = await lastValueFrom(await this.roundService.startGameObservable(payload));

    const gcsErrorResponse = response as GcsErrorResponse;
    if (gcsErrorResponse.error) {
      return gcsErrorResponse;
    }

    return {
      gameActionData: {
        ...data,
        gameData: typeof response === 'string' ? response : stringifyObject(response),
      },
    };
  }

  async stepDrawEvent(data: GameActionData): Promise<GameActionDataResponse> {
    const payload = this.buildAndParseGameRequestPayload(data);

    const response = await lastValueFrom(await this.roundService.stepDrawObservable(prepareStepDrawPayload(payload)));

    const gcsErrorResponse = response as GcsErrorResponse;
    const stepDrawResponse = response as ExecuteStepMathResponse;

    if (gcsErrorResponse.error) {
      return gcsErrorResponse;
    }

    return {
      gameActionData: {
        ...data,
        gameData: typeof stepDrawResponse === 'string' ? stepDrawResponse : stringifyObject(stepDrawResponse),
      },
    };
  }

  async cashoutEvent(data: GameActionData): Promise<GameActionDataResponse> {
    const payload = this.buildAndParseGameRequestPayload(data);

    const response = await lastValueFrom(await this.roundService.cashoutObservable(payload));

    const gcsErrorResponse = response as GcsErrorResponse;
    if (gcsErrorResponse.error) {
      return gcsErrorResponse;
    }

    return {
      gameActionData: {
        ...data,
        gameData: typeof response === 'string' ? response : stringifyObject(response),
      },
    };
  }

  async settleBetEvent(data: GameActionData): Promise<GameActionDataResponse> {
    const payload = this.buildAndParseGameRequestPayload(data);

    const response = await lastValueFrom(await this.roundService.settleBetObservable(prepareSettleBetPayload(payload)));

    const gcsErrorResponse = response as GcsErrorResponse;
    const settleBetResponse = response as SettleBetResponse;

    if (gcsErrorResponse.error) {
      return gcsErrorResponse;
    }

    return { gameActionData: { ...data, gameData: stringifyObject(settleBetResponse) } };
  }

  async cancelBetEvent(data: GameActionData): Promise<GameActionDataResponse> {
    const payload = this.buildAndParseGameRequestPayload(data);

    const response = await lastValueFrom(await this.roundService.cancelBetObservable(prepareSettleBetPayload(payload)));
    const gcsErrorResponse = response as GcsErrorResponse;
    const cancelBetResponse = response as CancelResponse;

    if (gcsErrorResponse.error) {
      return gcsErrorResponse;
    }

    return { gameActionData: { ...data, gameData: stringifyObject(cancelBetResponse.balance) } };
  }

  async endGameEvent(data: GameActionData): Promise<GameActionDataResponse> {
    const payload = this.buildAndParseGameRequestPayload(data);

    await lastValueFrom(await this.roundService.endGameObservable(data));

    return { gameActionData: { ...data, gameData: stringifyObject({ action: payload.action }) } };
  }

  private readonly prepareNewRound = (
    data: GameRequestWithResponsePayload,
    sessionId: string,
    gameId: string
  ): GameStateContext => {
    type RoundWithoutId = Omit<GameStateContext, 'id'>;
    type PartialRound = Partial<RoundWithoutId>;

    return {
      ...({ id: undefined } as PartialRound),
      cycleId: generateCycleId(),
      sessionId: sessionId,
      gameId: gameId,
      wageringState: WageringState.Open,
      cycleState: CycleState.CycleOpen,
      gameDataFromClient: JSON.stringify(data),
      gameState: prepareNewGameStateObject(),
      gameDataToClient: '{}',
      createdTime: convertToTimestamp(new Date().toISOString()),
      transitionNumber: -1,
      transitionInitiator: TransitionInitiator.Player,
      playMode: Number(this.metadataStorage.metadataProperties['play-mode' as keyof MetadataOptions]),
    } as GameStateContext;
  };

  private buildAndParseGameRequestPayload(data: GameActionData): GameRequestWithResponsePayload {
    const gameRequestPayload = parseObject<GameRequestWithResponsePayload>(data.gameData);
    gameRequestPayload.sessionId = data.sessionId;
    gameRequestPayload.gameVersion = data.gameVersion;
    gameRequestPayload.currencyCode = data.currencyCode;
    gameRequestPayload.gameId = data.gameId;

    return gameRequestPayload;
  }
}
