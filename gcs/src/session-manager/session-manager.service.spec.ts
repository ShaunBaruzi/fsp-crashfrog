import { Test, TestingModule } from '@nestjs/testing';
import { of, throwError } from 'rxjs';
import { SessionManagerService } from '../session-manager/session-manager.service';
import { mockLoggerEnvVariables, mockSessionEndpoint } from '../utils/jest-mock.constants';
import { ConfigService } from '@nestjs/config';
import { MetadataStorage } from '../metadata-storage/metadata-storage.service';
import * as FspCoreCommon from '@flutter-global/fsp-core-common';
import { handleCatchErrorResponse } from '../utils/helper-functions';
import { GameSessionManagementServiceClient } from '@flutter-global/fsp-platform-proto/dist/v1.0/game-session';
import { CoreLogger } from '@flutter-global/fsp-core-common';
import {
  GAME_SESSION_MANAGER_METADATA,
  HEALTH_CHECK_METADATA,
} from '@flutter-global/fsp-core-common/dist/constants/proto/v1.0/metadata';

jest.mock('@flutter-global/fsp-core-common', () => ({
  ...jest.requireActual('@flutter-global/fsp-core-common'),
  getServiceFromProto: jest.fn(),
}));

jest.mock('../utils/helper-functions', () => ({
  buildGRPCMetadata: jest.fn(),
  handleCatchErrorResponse: jest.fn(),
}));

describe('SessionManagerService', () => {
  let service: SessionManagerService;
  let sessionServiceClient: jest.Mocked<GameSessionManagementServiceClient>;
  let metadataStorage: MetadataStorage;
  let sessionHealthClient: { check: jest.Mock };

  beforeEach(async () => {
    mockLoggerEnvVariables();
    sessionHealthClient = {
      check: jest.fn(),
    };
    sessionServiceClient = {
      refreshSession: jest.fn(),
      createSession: jest.fn(),
      findByLaunchToken: jest.fn(),
      findSessionById: jest.fn(),
      findSessionByOperatorContext: jest.fn(),
      findSessionByHistoricalOperatorContext: jest.fn(),
      findHistoricalOperatorContextsByOperatorContext: jest.fn(),
      findSessionsByQuery: jest.fn(),
      findSessionStatusById: jest.fn(),
      updateSessionStatusById: jest.fn(),
      findNetPositionBySessionId: jest.fn(),
      findSessionConfigurationsBySessionId: jest.fn(),
    };

    jest.spyOn(FspCoreCommon, 'getServiceFromProto').mockImplementation((_, __, serviceName) => {
      if (serviceName === GAME_SESSION_MANAGER_METADATA.service) return sessionServiceClient;
      if (serviceName === HEALTH_CHECK_METADATA.service) return sessionHealthClient;
      throw new Error('Unknown service');
    });

    metadataStorage = {
      metadataProperties: { someProperty: 'someValue' },
    } as unknown as MetadataStorage;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SessionManagerService,
        {
          provide: MetadataStorage,
          useValue: metadataStorage,
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn().mockReturnValue(mockSessionEndpoint),
          },
        },
        {
          provide: 'CORE_LOGGER',
          useClass: CoreLogger,
        },
      ],
    }).compile();

    service = module.get<SessionManagerService>(SessionManagerService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('sessionManagementServiceClient should be defined', () => {
    expect(service['sessionManagementServiceClient']).toBeDefined();
  });

  describe('constructor', () => {
    it('should initialize gameStateEndpoint and sessionManagementServiceClient', () => {
      expect(service['sessionManagementServiceClient']).toBeDefined();
    });

    it('should initialize logger', () => {
      expect(service['logger']).toBeDefined();
    });
  });

  describe('refreshSession', () => {
    it('should call storeSessionStateTransition with correct parameters', async () => {
      sessionServiceClient.refreshSession.mockReturnValue(of({}));

      await service.refreshSession('123');
      expect(sessionServiceClient.refreshSession).toHaveBeenCalledWith({ sessionId: '123' }, expect.anything());
    });

    it('should handle errors correctly', async () => {
      const error = new Error('Test error');
      sessionServiceClient.refreshSession.mockReturnValue(throwError(() => error));

      await service.refreshSession('123');
      expect(handleCatchErrorResponse).toHaveBeenCalledWith(
        error,
        expect.anything(),
        'SessionManagerService.refreshSession'
      );
    });
  });

  describe('findSessionConfigurationsBySessionId', () => {
    it('should call findSessionConfigurationsBySessionId with correct parameters', async () => {
      sessionServiceClient.findSessionConfigurationsBySessionId.mockReturnValue(
        of({
          gameClientConfiguration: 'gameClientConfig',
          gameClientConfigurationStudio: 'gameClientConfigStudio',
          gameConfiguration: 'gameConfig',
          gameConfigurationStudio: 'gameConfigStudio',
          platformConfiguration: 'platformConfig',
        })
      );

      await service.findSessionConfigurationsBySessionId('123');
      expect(sessionServiceClient.findSessionConfigurationsBySessionId).toHaveBeenCalledWith(
        { sessionId: '123' },
        expect.anything()
      );
    });

    it('should handle errors correctly', async () => {
      const error = new Error('Test error');
      sessionServiceClient.findSessionConfigurationsBySessionId.mockReturnValue(throwError(() => error));

      await service.findSessionConfigurationsBySessionId('123');
      expect(handleCatchErrorResponse).toHaveBeenCalledWith(
        error,
        expect.anything(),
        'SessionManagerService.findSessionConfigurationsBySessionId'
      );
    });
  });

  describe('checkHealth', () => {
    it('should return true when health check status is SERVING (1)', async () => {
      sessionHealthClient.check.mockReturnValue(of({ status: 1 }));

      const result = await service.checkHealth();

      expect(result).toBe(true);
      expect(sessionHealthClient.check).toHaveBeenCalledWith({ service: 'readiness' });
    });

    it('should return false when health check status is NOT_SERVING (e.g., 0)', async () => {
      sessionHealthClient.check.mockReturnValue(of({ status: 0 }));

      const result = await service.checkHealth();

      expect(result).toBe(false);
    });

    it('should return false and log error when health check throws', async () => {
      const error = new Error('Health check failed');
      const loggerSpy = jest.spyOn(CoreLogger.prototype, 'error').mockImplementation();

      sessionHealthClient.check.mockReturnValue(throwError(() => error));

      const result = await service.checkHealth();

      expect(result).toBe(false);
      expect(loggerSpy).toHaveBeenCalled();
    });
  });
});
