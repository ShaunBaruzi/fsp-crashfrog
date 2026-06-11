import { Test, TestingModule } from '@nestjs/testing';
import { of, throwError } from 'rxjs';
import { JackpotEngineService } from './jackpot-engine.service';
import {
  mockLoggerEnvVariables,
  mockJackpotEngineEndpoint,
  mockContextWithJackpotWin,
} from '../utils/jest-mock.constants';
import { ConfigService } from '@nestjs/config';
import { MetadataStorage } from '../metadata-storage/metadata-storage.service';
import * as FspCoreCommon from '@flutter-global/fsp-core-common';
import { handleCatchErrorResponse } from '../utils/helper-functions';
import { CoreLogger } from '@flutter-global/fsp-core-common';
import { JackpotEngineClient } from '@flutter-global/fsp-core-common/dist/interfaces/proto/v1.0/jackpot-engine';
import { GameContext } from '../interface/interface';
import { RpcException } from '@nestjs/microservices';
import { JACKPOT_CONFIG } from '../configuration/configuration';

jest.mock('@flutter-global/fsp-core-common', () => ({
  ...jest.requireActual('@flutter-global/fsp-core-common'),
  getServiceFromProto: jest.fn(),
}));

jest.mock('../utils/helper-functions', () => ({
  buildGRPCMetadata: jest.fn((metadata, props) => {
    for (const [key, value] of Object.entries(props)) {
      metadata.set(key, value);
    }
  }),
  handleCatchErrorResponse: jest.fn(),
}));

describe('JackpotEngineService', () => {
  let service: JackpotEngineService;
  let jackpotEngineClient: jest.Mocked<JackpotEngineClient>;
  let metadataStorage: MetadataStorage;
  const playerId = 'player-1';

  beforeEach(async () => {
    mockLoggerEnvVariables();

    jackpotEngineClient = {
      recordBet: jest.fn(),
    };

    jest.spyOn(FspCoreCommon, 'getServiceFromProto').mockReturnValue(jackpotEngineClient);

    metadataStorage = {
      metadataProperties: { 'player-id': playerId, 'player-currency': 'USD' },
    } as unknown as MetadataStorage;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        JackpotEngineService,
        {
          provide: MetadataStorage,
          useValue: metadataStorage,
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn().mockImplementation((key: string) => {
              if (key === JACKPOT_CONFIG) {
                return { isJackpotGame: true, jackpotEngineEndpoint: mockJackpotEngineEndpoint };
              }
              return undefined;
            }),
          },
        },
        {
          provide: 'CORE_LOGGER',
          useClass: CoreLogger,
        },
      ],
    }).compile();

    service = module.get<JackpotEngineService>(JackpotEngineService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('jackpotEngineClient should be defined', () => {
    expect(service['jackpotEngineClient']).toBeDefined();
  });

  describe('constructor', () => {
    it('should initialize jackpotEngineEndpoint and jackpotEngineClient', () => {
      expect(service['jackpotEngineClient']).toBeDefined();
    });

    it('should initialize logger', () => {
      expect(service['logger']).toBeDefined();
    });
  });

  describe('recordBet', () => {
    it('should call recordBet with correct parameters built from GameContext', async () => {
      jackpotEngineClient.recordBet.mockReturnValue(
        of({
          success: {
            betId: 'bet-1',
            status: 1,
            result: [],
            createdAt: undefined,
          },
        })
      );

      await service.recordBet(mockContextWithJackpotWin as unknown as GameContext);

      const jackpotState = mockContextWithJackpotWin.round.jackpotStateData;

      expect(jackpotEngineClient.recordBet).toHaveBeenCalledWith(
        {
          themeId: jackpotState?.themeId,
          playerId: playerId,
          amount: mockContextWithJackpotWin.round.transactionalData!.amount,
          playerCurrency: jackpotState?.currencyCode,
          currencyExchangeRate: jackpotState?.currencyExchangeRate,
          transactionId: mockContextWithJackpotWin.round.transactionalData!.transactionId,
          cycleId: mockContextWithJackpotWin.round.cycleId,
          winResult: jackpotState?.winResult.map(({ poolId, isWinner }) => ({
            poolId,
            isWinner,
          })),
          context: {},
        },
        expect.anything()
      );
    });

    it('should call recordBet with empty array as win result', async () => {
      jackpotEngineClient.recordBet.mockReturnValue(
        of({
          success: {
            betId: 'bet-1',
            status: 1,
            result: [],
            createdAt: undefined,
          },
        })
      );

      const contextWithoutWinResult = structuredClone(mockContextWithJackpotWin);
      // @ts-expect-error - intentionally removing winResult to test the scenario
      contextWithoutWinResult.round.jackpotStateData.winResult = undefined;

      await service.recordBet(contextWithoutWinResult as unknown as GameContext);

      const jackpotState = contextWithoutWinResult.round.jackpotStateData;

      expect(jackpotEngineClient.recordBet).toHaveBeenCalledWith(
        {
          themeId: jackpotState?.themeId,
          playerId: playerId,
          amount: contextWithoutWinResult.round.transactionalData!.amount,
          playerCurrency: jackpotState?.currencyCode,
          currencyExchangeRate: jackpotState?.currencyExchangeRate,
          transactionId: contextWithoutWinResult.round.transactionalData!.transactionId,
          cycleId: contextWithoutWinResult.round.cycleId,
          winResult: [],
          context: {},
        },
        expect.anything()
      );
    });

    it('should return the response on success', async () => {
      const mockResponse = {
        success: {
          betId: 'bet-1',
          status: 1,
          result: [],
          createdAt: undefined,
        },
      };
      jackpotEngineClient.recordBet.mockReturnValue(of(mockResponse));

      const result = await service.recordBet(mockContextWithJackpotWin as unknown as GameContext);
      expect(result).toEqual(mockResponse);
    });

    it('should throw RpcException when response contains error', async () => {
      const mockErrorResponse = {
        error: {
          description: 'Something went wrong',
          errorCode: 500,
          errorMessage: 'Internal error',
          errorPayload: {},
        },
      };
      jackpotEngineClient.recordBet.mockReturnValue(of(mockErrorResponse));

      await service.recordBet(mockContextWithJackpotWin as unknown as GameContext);

      expect(handleCatchErrorResponse).toHaveBeenCalledWith(
        expect.any(RpcException),
        expect.anything(),
        'JackpotEngineService.recordBet'
      );
    });

    it('should handle errors correctly', async () => {
      const error = new Error('Test error');
      jackpotEngineClient.recordBet.mockReturnValue(throwError(() => error));

      await service.recordBet(mockContextWithJackpotWin as unknown as GameContext);
      expect(handleCatchErrorResponse).toHaveBeenCalledWith(error, expect.anything(), 'JackpotEngineService.recordBet');
    });
  });
});
