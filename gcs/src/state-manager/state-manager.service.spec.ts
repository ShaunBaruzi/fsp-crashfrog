import { Test, TestingModule } from '@nestjs/testing';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { StateManagerService } from '../state-manager/state-manager.service';
import {
  StoreGameSessionStateRequest,
  FindBySessionStateRequest,
  GetGameSessionStateResponse,
  SessionStateServiceClient,
} from '@flutter-global/fsp-platform-proto/dist/v1.0/game-state';
import {
  mockStoreGameSessionStateRequest,
  mockStateEndpoint,
  mockGameSessionStateSnapshot,
  mockGameSessionStateUpdate,
  mockLoggerEnvVariables,
} from '../utils/jest-mock.constants';
import { ConfigService } from '@nestjs/config';
import { MetadataStorage } from '../metadata-storage/metadata-storage.service';
import * as FspCoreCommon from '@flutter-global/fsp-core-common';
import { handleCatchErrorResponse } from '../utils/helper-functions';
import { CoreLogger } from '@flutter-global/fsp-core-common';
import {
  HEALTH_CHECK_METADATA,
  SESSION_STATE_METADATA,
} from '@flutter-global/fsp-core-common/dist/constants/proto/v1.0/metadata';
import { GameState } from '../interface/interface';

jest.mock('@flutter-global/fsp-core-common', () => ({
  ...jest.requireActual('@flutter-global/fsp-core-common'),
  getServiceFromProto: jest.fn(),
}));

jest.mock('../utils/helper-functions', () => ({
  buildGRPCMetadata: jest.fn(),
  handleCatchErrorResponse: jest.fn(),
}));

describe('StateManagerService', () => {
  let service: StateManagerService;
  let stateServiceClient: jest.Mocked<SessionStateServiceClient>;
  let stateHealthClient: { check: jest.Mock };
  let metadataStorage: MetadataStorage;
  let logger: jest.SpyInstance;

  beforeEach(async () => {
    mockLoggerEnvVariables();
    stateHealthClient = {
      check: jest.fn(),
    };

    logger = jest.spyOn(CoreLogger.prototype, 'debug').mockImplementation();

    stateServiceClient = {
      storeSessionStateTransition: jest.fn(),
      findLastSessionStateBySessionId: jest.fn(),
    };

    jest.spyOn(FspCoreCommon, 'getServiceFromProto').mockImplementation((_, __, serviceName) => {
      if (serviceName === SESSION_STATE_METADATA.service) return stateServiceClient;
      if (serviceName === HEALTH_CHECK_METADATA.service) return stateHealthClient;
      throw new Error('Unknown service');
    });

    metadataStorage = {
      metadataProperties: { someProperty: 'someValue' },
    } as unknown as MetadataStorage;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StateManagerService,
        {
          provide: MetadataStorage,
          useValue: metadataStorage,
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn().mockReturnValue(mockStateEndpoint),
          },
        },
        {
          provide: 'CORE_LOGGER',
          useClass: CoreLogger,
        },
      ],
    }).compile();

    service = module.get<StateManagerService>(StateManagerService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('sessionStateServiceClient should be defined', () => {
    expect(service['sessionStateServiceClient']).toBeDefined();
  });

  describe('constructor', () => {
    it('should initialize gameStateEndpoint and sessionStateServiceClient', () => {
      expect(service['sessionStateServiceClient']).toBeDefined();
    });

    it('should initialize logger', () => {
      expect(service['logger']).toBeDefined();
    });
  });

  describe('createRound', () => {
    it('should call storeSessionStateTransition with correct parameters', async () => {
      const newGameRound: StoreGameSessionStateRequest = { gameSessionState: mockGameSessionStateUpdate };
      const stored$ = new BehaviorSubject<boolean>(false);
      stateServiceClient.storeSessionStateTransition.mockReturnValue(of(mockStoreGameSessionStateRequest));

      await service.createRound(newGameRound, stored$, 0);
      expect(stateServiceClient.storeSessionStateTransition).toHaveBeenCalledWith(newGameRound, expect.anything());
    });

    it('should handle errors correctly', async () => {
      const newGameRound: StoreGameSessionStateRequest = { gameSessionState: mockGameSessionStateUpdate };
      const stored$ = new BehaviorSubject<boolean>(false);
      const error = new Error('Test error');
      stateServiceClient.storeSessionStateTransition.mockReturnValue(throwError(() => error));

      await service.createRound(newGameRound, stored$, 0);
      expect(handleCatchErrorResponse).toHaveBeenCalledWith(
        error,
        expect.anything(),
        'StateManagerService.createRound'
      );
    });

    it('should set stored to true', async () => {
      const newGameRound: StoreGameSessionStateRequest = { gameSessionState: mockGameSessionStateUpdate };
      const stored$ = new BehaviorSubject<boolean>(false);
      jest.spyOn(stored$, 'next');
      jest.spyOn(stored$, 'complete');
      stateServiceClient.storeSessionStateTransition.mockReturnValue(of(mockStoreGameSessionStateRequest));

      await service.createRound(newGameRound, stored$, GameState.roundOver);
      expect(stored$.next).toHaveBeenCalledWith(true);
      expect(stored$.complete).toHaveBeenCalled();
      expect(logger).toHaveBeenCalledWith(
        `[StateManagerService.createRound] Setting 'stored' observable to 'true' for the state 'roundOver'.`,
        {
          context: {
            playerId: undefined,
            sessionId: mockStoreGameSessionStateRequest.gameSessionState.sessionId,
          },
        }
      );
    });
  });

  describe('findLastStateBySessionId', () => {
    it('should call findLastSessionStateBySessionId with correct parameters', async () => {
      const findBySessionRequest: FindBySessionStateRequest = { sessionId: 'mockSessionId' };
      const expectedResponse: GetGameSessionStateResponse = { gameState: mockGameSessionStateSnapshot };

      stateServiceClient.findLastSessionStateBySessionId.mockReturnValue(of(expectedResponse));

      const result = await service.findLastStateBySessionId(findBySessionRequest);
      expect(stateServiceClient.findLastSessionStateBySessionId).toHaveBeenCalledWith(
        findBySessionRequest,
        expect.anything()
      );
      expect(result).toEqual(expectedResponse);
    });

    it('should handle errors correctly', async () => {
      const findBySessionRequest: FindBySessionStateRequest = { sessionId: 'mockSessionId' };
      const error = new Error('Test error');
      stateServiceClient.findLastSessionStateBySessionId.mockReturnValue(throwError(() => error));

      await service.findLastStateBySessionId(findBySessionRequest);
      expect(handleCatchErrorResponse).toHaveBeenCalledWith(
        error,
        expect.anything(),
        'StateManagerService.findLastStateBySessionId'
      );
    });
  });
  describe('checkHealth', () => {
    it('should return true when health check status is SERVING (1)', async () => {
      stateHealthClient.check.mockReturnValue(of({ status: 1 }));

      const result = await service.checkHealth();

      expect(result).toBe(true);
      expect(stateHealthClient.check).toHaveBeenCalledWith({ service: 'readiness' });
    });

    it('should return false when health check status is NOT_SERVING (e.g., 0)', async () => {
      stateHealthClient.check.mockReturnValue(of({ status: 0 }));

      const result = await service.checkHealth();

      expect(result).toBe(false);
    });

    it('should return false and log error when health check throws', async () => {
      const error = new Error('Health check failed');
      const loggerSpy = jest.spyOn(CoreLogger.prototype, 'error').mockImplementation();

      stateHealthClient.check.mockReturnValue(throwError(() => error));

      const result = await service.checkHealth();

      expect(result).toBe(false);
      expect(loggerSpy).toHaveBeenCalledWith('[StateManagerService] Health check failed', { err: error });
    });
  });
});
