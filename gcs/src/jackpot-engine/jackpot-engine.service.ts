import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { lastValueFrom } from 'rxjs';
import { Configuration, JACKPOT_CONFIG, JackpotConfig } from '../configuration/configuration';
import { CORE_LOGGER, CoreLogger, getServiceFromProto } from '@flutter-global/fsp-core-common';
import { Metadata } from '@grpc/grpc-js';
import { MetadataStorage } from '../metadata-storage/metadata-storage.service';
import { buildGRPCMetadata, handleCatchErrorResponse } from '../utils/helper-functions';
import { GameContext } from '../interface/interface';
import {
  JackpotEngineClient,
  RecordBetRequest,
  RecordBetResponse,
} from '@flutter-global/fsp-core-common/dist/interfaces/proto/v1.0/jackpot-engine';
import { JACKPOT_ENGINE_METADATA } from '@flutter-global/fsp-core-common/dist/constants/proto/v1.0/metadata';
import { RpcException } from '@nestjs/microservices';

@Injectable()
export class JackpotEngineService {
  private readonly jackpotEngineClient: JackpotEngineClient;

  private readonly jackpotEngineEndpoint: string;

  constructor(
    private readonly configService: ConfigService<Configuration, true>,
    private readonly metadataStorage: MetadataStorage,
    @Inject(CORE_LOGGER) private readonly logger: CoreLogger
  ) {
    this.jackpotEngineEndpoint = this.configService.get<JackpotConfig>(JACKPOT_CONFIG).jackpotEngineEndpoint;
    this.jackpotEngineClient = getServiceFromProto<JackpotEngineClient>(
      JACKPOT_ENGINE_METADATA.name,
      JACKPOT_ENGINE_METADATA.package,
      JACKPOT_ENGINE_METADATA.service,
      this.jackpotEngineEndpoint,
      'v1.0'
    );
  }

  async recordBet(context: GameContext): Promise<RecordBetResponse> {
    try {
      const metadata = new Metadata();
      buildGRPCMetadata(metadata, this.metadataStorage.metadataProperties);

      const request: RecordBetRequest = {
        themeId: context.round.jackpotStateData!.themeId,
        playerId: metadata.get('player-id')[0]! as string,
        amount: context.round.transactionalData!.amount,
        playerCurrency: metadata.get('player-currency')[0]! as string,
        currencyExchangeRate: context.round.jackpotStateData!.currencyExchangeRate,
        transactionId: context.round.transactionalData!.transactionId,
        cycleId: context.round.cycleId,
        winResult: (context.round.jackpotStateData?.winResult ?? []).map(({ poolId, isWinner }) => ({
          poolId,
          isWinner,
        })),
        context: {},
      };

      const response = await lastValueFrom(this.jackpotEngineClient.recordBet(request, metadata));

      if (response.error) {
        throw new RpcException({
          description: response.error.description,
          errorCode: response.error.errorCode,
          errorMessage: response.error.errorMessage,
        });
      }

      return response;
    } catch (error) {
      return handleCatchErrorResponse(error, this.logger, 'JackpotEngineService.recordBet');
    }
  }
}
