import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BehaviorSubject, firstValueFrom, lastValueFrom } from 'rxjs';
import { ENV_CONFIG, EnvConfig } from '../configuration/configuration';
import { CoreLogger, getServiceFromProto, Service } from '@flutter-global/fsp-core-common';
import {
  FindBySessionStateRequest,
  GetGameSessionStateResponse,
  SessionStateServiceClient,
  StoreGameSessionStateRequest,
} from '@flutter-global/fsp-platform-proto/dist/v1.0/game-state';
import { Metadata } from '@grpc/grpc-js';
import { MetadataStorage } from '../metadata-storage/metadata-storage.service';
import { buildGRPCMetadata, handleCatchErrorResponse } from '../utils/helper-functions';
import {
  HEALTH_CHECK_METADATA,
  SESSION_STATE_METADATA,
} from '@flutter-global/fsp-core-common/dist/constants/proto/v1.0/metadata';
import { FINAL_STATES } from 'src/utils/common.constants';
import { GameState } from 'src/interface/interface';
import { HealthClient } from '@flutter-global/fsp-platform-proto/dist/v1.0/health';

@Injectable()
export class StateManagerService {
  private readonly sessionStateServiceClient: SessionStateServiceClient;

  private readonly stateHealthClient: HealthClient;

  private readonly gameStateEndpoint: string;

  constructor(
    private readonly configService: ConfigService<EnvConfig, true>,
    private readonly metadataStorage: MetadataStorage,
    @Inject('CORE_LOGGER') private readonly logger: CoreLogger
  ) {
    this.gameStateEndpoint = this.configService.get<EnvConfig>(ENV_CONFIG, { infer: true }).stateEndpoint;
    this.sessionStateServiceClient = getServiceFromProto<SessionStateServiceClient>(
      SESSION_STATE_METADATA.name,
      SESSION_STATE_METADATA.package,
      SESSION_STATE_METADATA.service,
      this.gameStateEndpoint,
      'v1.0'
    );
    this.stateHealthClient = getServiceFromProto<HealthClient>(
      HEALTH_CHECK_METADATA.name,
      HEALTH_CHECK_METADATA.package,
      HEALTH_CHECK_METADATA.service,
      this.gameStateEndpoint,
      'v1.0'
    );
  }

  async createRound(
    newGameRound: StoreGameSessionStateRequest,
    stored: BehaviorSubject<boolean>,
    state: number
  ): Promise<void> {
    const metadata = new Metadata();
    buildGRPCMetadata(metadata, this.metadataStorage.metadataProperties);

    try {
      const response = await lastValueFrom(
        this.sessionStateServiceClient.storeSessionStateTransition(newGameRound, metadata)
      );

      if (!!response && FINAL_STATES.includes(state)) {
        this.logger.debug(
          `[StateManagerService.createRound] Setting 'stored' observable to 'true' for the state '${GameState[state]}'.`,
          {
            context: {
              playerId: metadata.get('player-id')[0],
              sessionId: newGameRound.gameSessionState?.sessionId,
            },
          }
        );
        stored.next(true);
        stored.complete();
      }
    } catch (error) {
      return handleCatchErrorResponse(error, this.logger, 'StateManagerService.createRound');
    }
  }

  async findLastStateBySessionId(
    findBySessionRequest: FindBySessionStateRequest
  ): Promise<GetGameSessionStateResponse> {
    const metadata = new Metadata();
    buildGRPCMetadata(metadata, this.metadataStorage.metadataProperties);
    try {
      const round = await lastValueFrom(
        this.sessionStateServiceClient.findLastSessionStateBySessionId(findBySessionRequest, metadata)
      );
      return round;
    } catch (error) {
      return handleCatchErrorResponse(error, this.logger, 'StateManagerService.findLastStateBySessionId');
    }
  }

  async checkHealth(): Promise<boolean> {
    try {
      const response = await firstValueFrom(this.stateHealthClient.check({ service: Service.Readiness }));
      return response.status === 1;
    } catch (error) {
      this.logger.error('[StateManagerService] Health check failed', { err: error });
      return false;
    }
  }
}
