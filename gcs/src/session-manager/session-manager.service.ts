import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom, lastValueFrom } from 'rxjs';
import { ENV_CONFIG, EnvConfig } from '../configuration/configuration';
import { CoreLogger, getServiceFromProto, Service } from '@flutter-global/fsp-core-common';
import {
  GameSessionManagementServiceClient,
  SessionConfigurationResponse,
  SessionResponse,
} from '@flutter-global/fsp-platform-proto/dist/v1.0/game-session';
import { Metadata } from '@grpc/grpc-js';
import { MetadataStorage } from '../metadata-storage/metadata-storage.service';
import { buildGRPCMetadata, handleCatchErrorResponse } from '../utils/helper-functions';
import {
  GAME_SESSION_MANAGER_METADATA,
  HEALTH_CHECK_METADATA,
} from '@flutter-global/fsp-core-common/dist/constants/proto/v1.0/metadata';
import { HealthClient } from '@flutter-global/fsp-platform-proto/dist/v1.0/health';

@Injectable()
export class SessionManagerService {
  private sessionManagementServiceClient: GameSessionManagementServiceClient;

  private readonly sessionHealthClient: HealthClient;

  private gameSessionEndpoint: string;

  constructor(
    private readonly configService: ConfigService<EnvConfig, true>,
    private readonly metadataStorage: MetadataStorage,
    @Inject('CORE_LOGGER') private readonly logger: CoreLogger
  ) {
    this.gameSessionEndpoint = this.configService.get<EnvConfig>(ENV_CONFIG, { infer: true }).sessionEndpoint;
    this.sessionManagementServiceClient = getServiceFromProto<GameSessionManagementServiceClient>(
      GAME_SESSION_MANAGER_METADATA.name,
      GAME_SESSION_MANAGER_METADATA.package,
      GAME_SESSION_MANAGER_METADATA.service,
      this.gameSessionEndpoint,
      'v1.0'
    );

    this.sessionHealthClient = getServiceFromProto<HealthClient>(
      HEALTH_CHECK_METADATA.name,
      HEALTH_CHECK_METADATA.package,
      HEALTH_CHECK_METADATA.service,
      this.gameSessionEndpoint,
      'v1.0'
    );
  }

  async refreshSession(sessionId: string): Promise<SessionResponse> {
    const metadata = new Metadata();
    buildGRPCMetadata(metadata, this.metadataStorage.metadataProperties);

    try {
      return await lastValueFrom(this.sessionManagementServiceClient.refreshSession({ sessionId }, metadata));
    } catch (error) {
      return handleCatchErrorResponse(error, this.logger, 'SessionManagerService.refreshSession');
    }
  }

  async findSessionConfigurationsBySessionId(sessionId: string): Promise<SessionConfigurationResponse> {
    const metadata = new Metadata();
    buildGRPCMetadata(metadata, this.metadataStorage.metadataProperties);

    try {
      return await lastValueFrom(
        this.sessionManagementServiceClient.findSessionConfigurationsBySessionId({ sessionId }, metadata)
      );
    } catch (error) {
      return handleCatchErrorResponse(error, this.logger, 'SessionManagerService.findSessionConfigurationsBySessionId');
    }
  }

  async checkHealth(): Promise<boolean> {
    try {
      const response = await firstValueFrom(this.sessionHealthClient.check({ service: Service.Readiness }));
      return response.status === 1;
    } catch (error) {
      this.logger.error('[SessionService] Health check failed', { err: error });
      return false;
    }
  }
}
