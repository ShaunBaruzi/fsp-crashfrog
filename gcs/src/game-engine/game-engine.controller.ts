import { Controller, Inject, UseFilters, UseInterceptors } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { GameEngineService } from './game-engine.service';
import {
  EndGameRequest,
  GameActionData,
  GameActionDataResponse,
} from '@flutter-global/fsp-platform-proto/dist/v1.0/game-engine';
import { GrpcExceptionInterceptor } from '../exception/grpc-exception.interceptor';
import { isSessionIdValid, parseObject, validateGameDataFormat } from '../utils/helper-functions';
import { GameEngineActionType, GameRequestWithResponsePayload } from '../interface/interface';
import { MetadataInterceptor } from '../interceptor/metadata.interceptor';
import { Observable } from 'rxjs';
import { RoundService } from '../round/round.service';
import { GrpcExceptionFilter } from '../filter/grpc-exception.filter';
import { CustomInvalidArgumentError } from '@flutter-global/fsp-core-common/dist/utils/errors/grpc-error';
import { EMPTY_DESCRIPTION } from 'src/exception/grpc-exception.constants';
import { CoreLogger } from '@flutter-global/fsp-core-common';

@Controller('gameEngine')
export class GameEngineController {
  constructor(
    private readonly gameEngineService: GameEngineService,
    private readonly roundService: RoundService,
    @Inject('CORE_LOGGER') private readonly logger: CoreLogger
  ) {}

  @GrpcMethod('GameEngine', 'GameRequestWithResponse')
  @UseInterceptors(GrpcExceptionInterceptor)
  @UseInterceptors(MetadataInterceptor)
  @UseFilters(GrpcExceptionFilter)
  async gameRequestWithResponse(requestData: GameActionData): Promise<GameActionDataResponse> {
    validateGameDataFormat(requestData.gameData);

    const { action } = parseObject<GameRequestWithResponsePayload>(requestData.gameData);
    const sessionId = requestData.sessionId;

    if (!isSessionIdValid(sessionId)) {
      return { error: CustomInvalidArgumentError(EMPTY_DESCRIPTION) };
    }

    this.logger.info(`Received '${action}' game action for the session using the ID: ${sessionId}.`);
    this.logger.trace(`'${action}' game action data`, { context: requestData });

    switch (action) {
      case GameEngineActionType.INITIALISE:
        return this.gameEngineService.initEvent(requestData);
      case GameEngineActionType.PLACE_BET:
        return this.gameEngineService.placeBetEvent(requestData);
      case GameEngineActionType.CANCEL_BET:
        return this.gameEngineService.cancelBetEvent(requestData);
      case GameEngineActionType.START_GAME:
        return this.gameEngineService.startGameEvent(requestData);
      case GameEngineActionType.CASHOUT:
        return this.gameEngineService.cashoutEvent(requestData);
      case GameEngineActionType.STEP:
      case GameEngineActionType.STEP_DRAW:
        return this.gameEngineService.stepDrawEvent(requestData);
      case GameEngineActionType.RETRY_SETTLE_BET:
        return this.gameEngineService.settleBetEvent(requestData);
      case GameEngineActionType.RETRY_CANCEL_BET:
        return this.gameEngineService.cancelBetEvent(requestData);
      default:
        return { error: CustomInvalidArgumentError(EMPTY_DESCRIPTION) };
    }
  }

  @GrpcMethod('GameEngine', 'EndGame')
  @UseInterceptors(GrpcExceptionInterceptor)
  @UseInterceptors(MetadataInterceptor)
  async endGame(endGameData: EndGameRequest): Promise<Observable<unknown>> {
    return this.roundService.endGame(endGameData);
  }
}
