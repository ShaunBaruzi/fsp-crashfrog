import { Inject, Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { GameContext, MachineEvent } from '../interface/interface';
import {
  BalanceRequest,
  BalanceResponse,
  BetRequest,
  BetResponse,
  CancelRequest,
  CancelResponse,
  SettleRequest,
  SettleResponse,
  WageringServiceClient,
} from '@flutter-global/fsp-platform-proto/dist/v1.0/wagering';
import { lastValueFrom, Observable } from 'rxjs';
import { Metadata } from '@grpc/grpc-js';
import { buildGRPCMetadata, buildLoggingContext, handleCatchErrorResponse } from '../utils/helper-functions';
import { MetadataStorage } from '../metadata-storage/metadata-storage.service';
import { NOT_FOUND } from '../exception/grpc-exception.constants';
import { SessionManagerService } from 'src/session-manager/session-manager.service';
import { CoreLogger, getServiceFromProto } from '@flutter-global/fsp-core-common';
import { ConfigService } from '@nestjs/config';
import { ENV_CONFIG, EnvConfig } from 'src/configuration/configuration';
import { WAGERING_METADATA } from '@flutter-global/fsp-core-common/dist/constants/proto/v1.0/metadata';
import { CriticalCasinoService } from './critical-casino.service';

@Injectable()
export class CasinoService {
  private readonly wageringServiceClient: WageringServiceClient;

  private readonly wageringEndpoint: string;

  constructor(
    @Inject('CORE_LOGGER') private readonly logger: CoreLogger,
    private readonly configService: ConfigService<EnvConfig, true>,
    private readonly metadataStorage: MetadataStorage,
    private readonly sessionService: SessionManagerService,
    private readonly criticalCasinoService: CriticalCasinoService
  ) {
    const configServiceData = this.configService.get<EnvConfig>(ENV_CONFIG, { infer: true });
    this.wageringEndpoint = configServiceData.wageringEndpoint;

    this.wageringServiceClient = getServiceFromProto<WageringServiceClient>(
      WAGERING_METADATA.name,
      WAGERING_METADATA.package,
      WAGERING_METADATA.service,
      this.wageringEndpoint,
      'v1.0'
    );
  }

  async balance(context: GameContext): Promise<BalanceResponse> {
    const metadata = new Metadata();
    buildGRPCMetadata(metadata, this.metadataStorage.metadataProperties);

    const balanceRequest: BalanceRequest = this.criticalCasinoService.prepareBalanceRequest(context);

    this.logger.trace('[Casino Service] balance request', {
      context: { ...balanceRequest, metadata: JSON.stringify(metadata) },
    });

    try {
      let balanceResponse: BalanceResponse = await lastValueFrom(
        this.wageringServiceClient.balance(balanceRequest, metadata)
      );
      if (balanceResponse.error?.errorCode === 401) {
        balanceResponse = await this.retryOperation<BalanceRequest, BalanceResponse>(
          context,
          balanceRequest,
          metadata,
          this.wageringServiceClient.balance
        );
      }

      if (balanceResponse.error) {
        throw new RpcException({
          description: balanceResponse.error.description,
          errorCode: balanceResponse.error.errorCode,
          errorMessage: balanceResponse.error.errorMessage,
        });
      }

      return balanceResponse;
    } catch (err: unknown) {
      this.logger.error('Error while fetching the balance', { err, context: balanceRequest });
      return handleCatchErrorResponse(err, this.logger, 'CasinoService.balance');
    }
  }

  async wager(context: GameContext): Promise<BetResponse> {
    const metadata = new Metadata();
    buildGRPCMetadata(metadata, this.metadataStorage.metadataProperties);

    const betRequest: BetRequest = this.criticalCasinoService.prepareBetRequest(context);

    this.logger.trace('[Casino Service] wager request', {
      context: { ...betRequest, metadata: JSON.stringify(metadata) },
    });

    try {
      let betResponse = await lastValueFrom(this.wageringServiceClient.bet(betRequest, metadata));

      if (betResponse.error?.errorCode === 401) {
        betResponse = await this.retryOperation<BetRequest, BetResponse>(
          context,
          betRequest,
          metadata,
          this.wageringServiceClient.bet
        );
      }

      if (betResponse.error) {
        throw new RpcException({
          description: betResponse.error.description,
          errorCode: betResponse.error.errorCode,
          errorMessage: betResponse.error.errorMessage,
        });
      }

      return betResponse;
    } catch (err: unknown) {
      this.logger.error('Error while placing a bet', { err, context: betRequest });
      return handleCatchErrorResponse(err, this.logger, 'CasinoService.wager');
    }
  }

  async endWager(context: GameContext, event: MachineEvent): Promise<SettleResponse> {
    const metadata = new Metadata();
    buildGRPCMetadata(metadata, this.metadataStorage.metadataProperties);

    const settleRequest: SettleRequest = this.criticalCasinoService.prepareSettleRequest(context);

    this.logger.trace('[Casino Service] endWager request', {
      context: { ...settleRequest, metadata: JSON.stringify(metadata) },
    });

    try {
      let settleResponse = await lastValueFrom(this.wageringServiceClient.settle(settleRequest, metadata));

      if (settleResponse.error?.errorCode === 401) {
        settleResponse = await this.retryOperation<SettleRequest, SettleResponse>(
          context,
          settleRequest,
          metadata,
          this.wageringServiceClient.settle
        );
      }

      if (settleResponse.error) {
        if (event?.type?.includes('endGame')) {
          throw new RpcException({ code: settleResponse.error.errorCode, message: settleResponse.error.description });
        }
        throw new RpcException({
          description: settleResponse.error.description,
          errorCode: settleResponse.error.errorCode,
          errorMessage: settleResponse.error.errorMessage,
        });
      }

      return settleResponse;
    } catch (err: unknown) {
      this.logger.error('Error during settlement', { err, context: settleRequest });
      return handleCatchErrorResponse(err, this.logger, 'CasinoService.endWager');
    }
  }

  async cancel(context: GameContext): Promise<CancelResponse> {
    const metadata = new Metadata();
    buildGRPCMetadata(metadata, this.metadataStorage.metadataProperties);

    const {
      round: { gameId },
      round: { cycleId },
    } = context;
    const transactionId = context.round.transactionalData?.transactionId;

    const cancelRequest: CancelRequest = {
      gameId,
      cycleId: cycleId as unknown as string,
      transactionId: transactionId as string,
    };

    this.logger.trace('[Casino Service] cancel request', {
      context: { ...cancelRequest, metadata: JSON.stringify(metadata) },
    });

    try {
      let cancelResponse = await lastValueFrom(this.wageringServiceClient.cancel(cancelRequest, metadata));

      if (cancelResponse.error?.errorCode === 401) {
        cancelResponse = await this.retryOperation<CancelRequest, CancelResponse>(
          context,
          cancelRequest,
          metadata,
          this.wageringServiceClient.cancel
        );
      }

      if (cancelResponse.error) {
        throw new RpcException({
          description: cancelResponse.error.description,
          errorCode: cancelResponse.error.errorCode,
          errorMessage: cancelResponse.error.errorMessage,
        });
      }

      return cancelResponse;
    } catch (err: unknown) {
      this.logger.error('Error while cancelling a bet', { err, context: cancelRequest });
      return handleCatchErrorResponse(err, this.logger, 'CasinoService.cancel');
    }
  }

  async retryOperation<RequestType, ResponseType>(
    context: GameContext,
    request: RequestType,
    metadata: Metadata,
    operation: (request: RequestType, metadata?: Metadata) => Observable<ResponseType>
  ): Promise<ResponseType> {
    this.logger.warn('Operator context expired, refreshing session...', buildLoggingContext(context));
    const sessionResponse = await this.sessionService.refreshSession(context.round.sessionId);

    if (sessionResponse.error) {
      throw new RpcException(sessionResponse.error);
    }

    this.logger.info(`Session using id ${context.round.sessionId} refreshed successfully.`);

    if (!sessionResponse.session) {
      this.logger.error('Could not find the requested session during the refresh process', {
        err: sessionResponse.error,
        context: { request, metadata },
      });
      throw new RpcException({ code: 404, message: NOT_FOUND });
    }

    metadata.set('operator-context', sessionResponse.session.operatorContext);

    return lastValueFrom(operation(request, metadata));
  }
}
