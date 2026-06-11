import { Inject, Injectable } from '@nestjs/common';
import { Metadata, MetadataOptions } from '@grpc/grpc-js';
import { GameMathService } from './game-math.service';
import {
  GetStartupDataRequest,
  GetStartupDataResponse,
  ExecuteBetMathRequest,
  ExecuteBetMathResponse,
  ExecuteStepMathRequest,
  ExecuteStepMathResponse,
  ExecuteEndGameMathRequest,
  ExecuteEndGameMathResponse,
} from '@flutter-global/fsp-platform-proto/dist/v1.0/math-engine';
import { DefaultMissingValues } from '../utils/critical-helper-functions';
import { buildGRPCMetadata, handleCatchErrorResponse } from '../utils/helper-functions';
import { MetadataStorage } from '../metadata-storage/metadata-storage.service';
import { ACTION } from '../utils/common.constants';
import { CoreLogger } from '@flutter-global/fsp-core-common';

@Injectable()
export class MathService {
  constructor(
    private readonly grpcMathService: GameMathService,
    private readonly metadataStorage: MetadataStorage,
    @Inject('CORE_LOGGER') private readonly logger: CoreLogger
  ) {}

  @DefaultMissingValues(ACTION.GET_STARTUP_DATA)
  async getStartupData(startupData: GetStartupDataRequest, sessionId: string): Promise<GetStartupDataResponse> {
    const metadata = new Metadata();
    buildGRPCMetadata(metadata, { ...this.metadataStorage.metadataProperties, sessionId } as MetadataOptions);
    try {
      this.logger.trace(`Calling the math engine 'getStartupData' method.`, { context: startupData });
      const startupResponse = await this.grpcMathService.getStartupData(startupData, metadata);
      /**
       * DefaultMissingValues decorator will add any missing values to the response
       */
      return startupResponse;
    } catch (error) {
      this.logger.error(`Error while fetching the math startup data.`, {
        context: { playerId: metadata.get('player-id')[0] },
        err: error,
      });
      return handleCatchErrorResponse(error, this.logger, 'MathService.getStartupData');
    }
  }

  @DefaultMissingValues(ACTION.BET)
  async bet(betMathRequest: ExecuteBetMathRequest, sessionId: string): Promise<ExecuteBetMathResponse> {
    const metadata = new Metadata();
    buildGRPCMetadata(metadata, { ...this.metadataStorage.metadataProperties, sessionId } as MetadataOptions);
    try {
      this.logger.trace(`Calling the math engine 'bet' method.`, { context: betMathRequest });
      const betResponse = await this.grpcMathService.bet(betMathRequest, metadata);

      /**
       * DefaultMissingValues decorator will add any missing values to the response
       */
      return betResponse;
    } catch (error) {
      this.logger.error(`Error while executing the bet math logic.`, {
        context: { playerId: metadata.get('player-id')[0] },
        err: error,
      });
      return handleCatchErrorResponse(error, this.logger, 'MathService.bet');
    }
  }

  @DefaultMissingValues(ACTION.STEP)
  async step(stepMathRequest: ExecuteStepMathRequest, sessionId: string): Promise<ExecuteStepMathResponse> {
    const metadata = new Metadata();
    buildGRPCMetadata(metadata, { ...this.metadataStorage.metadataProperties, sessionId } as MetadataOptions);
    try {
      this.logger.trace(`Calling the math engine 'step' method.`, { context: stepMathRequest });
      const stepResponse = await this.grpcMathService.step(stepMathRequest, metadata);

      /**
       * DefaultMissingValues decorator will add any missing values to the response
       */
      return stepResponse;
    } catch (error) {
      this.logger.error(`Error while executing the step math logic.`, {
        context: { playerId: metadata.get('player-id')[0] },
        err: error,
      });
      return handleCatchErrorResponse(error, this.logger, 'MathService.step');
    }
  }

  @DefaultMissingValues(ACTION.END_GAME)
  async endGame(endGameData: ExecuteEndGameMathRequest, sessionId: string): Promise<ExecuteEndGameMathResponse> {
    const metadata = new Metadata();
    buildGRPCMetadata(metadata, { ...this.metadataStorage.metadataProperties, sessionId } as MetadataOptions);
    try {
      this.logger.trace(`Calling the math engine 'endGame' method.`, { context: endGameData });
      const endGameResponse = await this.grpcMathService.endGame(endGameData, metadata);

      /**
       * DefaultMissingValues decorator will add any missing values to the response
       */
      return endGameResponse;
    } catch (error) {
      this.logger.error(`Error while executing the end game math logic.`, {
        context: { playerId: metadata.get('player-id')[0] },
        err: error,
      });
      return handleCatchErrorResponse(error, this.logger, 'MathService.endGame');
    }
  }
}
