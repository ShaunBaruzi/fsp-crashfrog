import { Test, TestingModule } from '@nestjs/testing';
import { GameEngineService } from '../game-engine/game-engine.service';
import { RoundService } from '../round/round.service';
import { of } from 'rxjs';
import { GameEngineActionType } from '../interface/interface';
import {
  mockGameRequestWithResponsePayload,
  mockGameActionData,
  mockClientEventResponse,
  mockClientBetResponse,
  mockGcsErrorResponse,
  mockClientStepResponse,
  metadataStorageMock,
} from '../utils/jest-mock.constants';
import { stringifyObject } from '../utils/helper-functions';
import { GameActionDataResponse } from '@flutter-global/fsp-platform-proto/dist/v1.0/game-engine';
import { CancelResponse } from '@flutter-global/fsp-platform-proto/dist/v1.0/wagering';
import { UNAVAILABLE } from '../exception/grpc-exception.constants';
import { MetadataStorage } from 'src/metadata-storage/metadata-storage.service';
import { ClsModule } from 'nestjs-cls';

describe('GameEngineService', () => {
  let service: GameEngineService;
  let roundService: RoundService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      imports: [ClsModule.forRoot({ global: true })],
      providers: [
        GameEngineService,
        { provide: MetadataStorage, useValue: metadataStorageMock },
        {
          provide: RoundService,
          useValue: {
            startRoundObservable: jest.fn(),
            placeBetObservable: jest.fn(),
            stepDrawObservable: jest.fn(),
            settleBetObservable: jest.fn(),
            cancelBetObservable: jest.fn(),
            endGameObservable: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<GameEngineService>(GameEngineService);
    roundService = module.get<RoundService>(RoundService);
  });

  describe('initEvent', () => {
    it('should process data correctly on success', async () => {
      const mockPayload = mockGameRequestWithResponsePayload(GameEngineActionType.INITIALISE);
      const mockGameActionDataRequest = mockGameActionData(GameEngineActionType.INITIALISE, mockPayload);

      const mockGameActionDataResponse: GameActionDataResponse = {
        gameActionData: {
          ...mockGameActionDataRequest,
          gameData: '{"cashOut":false,"credits":"0","win":"0","gameData":"{}","config":{}}',
        },
      };

      jest.spyOn(roundService, 'startRoundObservable').mockReturnValue(Promise.resolve(of(mockClientEventResponse)));

      const result = await service.initEvent(mockGameActionDataRequest);

      expect(result).toMatchObject(mockGameActionDataResponse);
    });

    it('should handle errors correctly', async () => {
      const mockPayload = mockGameRequestWithResponsePayload(GameEngineActionType.INITIALISE);
      const mockGameActionDataRequest = mockGameActionData(GameEngineActionType.INITIALISE, mockPayload);

      jest.spyOn(roundService, 'startRoundObservable').mockReturnValue(Promise.reject(new Error('Test Error')));

      await expect(service.initEvent(mockGameActionDataRequest)).rejects.toThrow('Test Error');
    });

    it('should handle GCS error responses', async () => {
      const mockPayload = mockGameRequestWithResponsePayload(GameEngineActionType.INITIALISE);
      const mockGameActionDataRequest = mockGameActionData(GameEngineActionType.INITIALISE, mockPayload);

      jest.spyOn(roundService, 'startRoundObservable').mockReturnValue(Promise.resolve(of(mockGcsErrorResponse)));

      const result = await service.initEvent(mockGameActionDataRequest);

      expect(result).toMatchObject(mockGcsErrorResponse);
      expect(result).toHaveProperty('error');
    });
  });

  describe('placeBetEvent', () => {
    it('should process data correctly on success', async () => {
      const mockPayload = mockGameRequestWithResponsePayload(GameEngineActionType.PLACE_BET);
      const mockGameActionDataRequest = mockGameActionData(GameEngineActionType.PLACE_BET, mockPayload);

      const mockGameActionDataResponse: GameActionDataResponse = {
        gameActionData: {
          ...mockGameActionDataRequest,
          gameData: '{"cashOut":false,"credits":"0","win":"0","gameData":"{}"}',
        },
      };

      jest.spyOn(roundService, 'placeBetObservable').mockReturnValue(Promise.resolve(of(mockClientBetResponse)));

      const result = await service.placeBetEvent(mockGameActionDataRequest);

      expect(result).toEqual(mockGameActionDataResponse);
    });

    it('should handle errors correctly', async () => {
      const mockPayload = mockGameRequestWithResponsePayload(GameEngineActionType.PLACE_BET);
      const mockGameActionDataRequest = mockGameActionData(GameEngineActionType.PLACE_BET, mockPayload);

      jest.spyOn(roundService, 'placeBetObservable').mockReturnValue(Promise.reject(new Error('Test Error')));

      await expect(service.placeBetEvent(mockGameActionDataRequest)).rejects.toThrow('Test Error');
    });

    it('should process data correctly on success', async () => {
      const mockPayload = mockGameRequestWithResponsePayload(GameEngineActionType.PLACE_BET);
      const mockGameActionDataRequest = mockGameActionData(GameEngineActionType.PLACE_BET, mockPayload);

      jest.spyOn(roundService, 'placeBetObservable').mockReturnValue(Promise.resolve(of(mockGcsErrorResponse)));

      const result = await service.placeBetEvent(mockGameActionDataRequest);

      expect(result).toEqual(mockGcsErrorResponse);
      expect(result).toHaveProperty('error');
    });
  });

  describe('stepDrawEvent', () => {
    it('should process data correctly on success', async () => {
      const mockPayload = mockGameRequestWithResponsePayload(GameEngineActionType.STEP_DRAW);
      const mockGameActionDataRequest = mockGameActionData(GameEngineActionType.STEP_DRAW, mockPayload);

      const mockGameActionDataResponse: GameActionDataResponse = {
        gameActionData: {
          ...mockGameActionDataRequest,
          gameData: '{"cashOut":false,"credits":"0","win":"0","gameData":"{}"}',
        },
      };

      jest.spyOn(roundService, 'stepDrawObservable').mockReturnValue(Promise.resolve(of(mockClientStepResponse)));

      const result = await service.stepDrawEvent(mockGameActionDataRequest);

      expect(result).toEqual(mockGameActionDataResponse);
    });

    it('should handle errors correctly', async () => {
      const mockPayload = mockGameRequestWithResponsePayload(GameEngineActionType.STEP_DRAW);
      const mockGameActionDataRequest = mockGameActionData(GameEngineActionType.STEP_DRAW, mockPayload);

      jest.spyOn(roundService, 'stepDrawObservable').mockReturnValue(Promise.reject(new Error('Test Error')));

      await expect(service.stepDrawEvent(mockGameActionDataRequest)).rejects.toThrow('Test Error');
    });

    it('should process data correctly on success', async () => {
      const mockPayload = mockGameRequestWithResponsePayload(GameEngineActionType.STEP_DRAW);
      const mockGameActionDataRequest = mockGameActionData(GameEngineActionType.STEP_DRAW, mockPayload);

      jest.spyOn(roundService, 'stepDrawObservable').mockReturnValue(Promise.resolve(of(mockGcsErrorResponse)));

      const result = await service.stepDrawEvent(mockGameActionDataRequest);

      expect(result).toEqual(mockGcsErrorResponse);
      expect(result).toHaveProperty('error');
    });
  });

  describe('settleBetEvent', () => {
    it('should process data correctly on success', async () => {
      const mockPayload = mockGameRequestWithResponsePayload(GameEngineActionType.RETRY_SETTLE_BET);
      const mockGameActionDataRequest = mockGameActionData(GameEngineActionType.RETRY_SETTLE_BET, mockPayload);

      const mockGameActionDataResponse: GameActionDataResponse = {
        gameActionData: {
          ...mockGameActionDataRequest,
          gameData: '{"cashOut":false,"credits":"0","win":"0","gameData":"{}"}',
        },
      };

      jest.spyOn(roundService, 'settleBetObservable').mockReturnValue(Promise.resolve(of(mockClientBetResponse)));

      const result = await service.settleBetEvent(mockGameActionDataRequest);

      expect(result).toEqual(mockGameActionDataResponse);
    });

    it('should handle errors correctly', async () => {
      const mockPayload = mockGameRequestWithResponsePayload(GameEngineActionType.RETRY_SETTLE_BET);
      const mockGameActionDataRequest = mockGameActionData(GameEngineActionType.RETRY_SETTLE_BET, mockPayload);

      jest.spyOn(roundService, 'settleBetObservable').mockReturnValue(Promise.reject(new Error('Test Error')));

      await expect(service.settleBetEvent(mockGameActionDataRequest)).rejects.toThrow('Test Error');
    });

    it('should process data correctly on success', async () => {
      const mockPayload = mockGameRequestWithResponsePayload(GameEngineActionType.RETRY_SETTLE_BET);
      const mockGameActionDataRequest = mockGameActionData(GameEngineActionType.RETRY_SETTLE_BET, mockPayload);

      jest.spyOn(roundService, 'settleBetObservable').mockReturnValue(Promise.resolve(of(mockGcsErrorResponse)));

      const result = await service.settleBetEvent(mockGameActionDataRequest);

      expect(result).toEqual(mockGcsErrorResponse);
      expect(result).toHaveProperty('error');
    });
  });

  describe('cancelBetEvent', () => {
    it('should process data correctly on success', async () => {
      const mockPayload = mockGameRequestWithResponsePayload(GameEngineActionType.RETRY_CANCEL_BET);
      const mockData = mockGameActionData(GameEngineActionType.RETRY_CANCEL_BET, mockPayload);

      const mockCancelResponse: CancelResponse = { balance: { balance: '1000' } };

      jest.spyOn(roundService, 'cancelBetObservable').mockReturnValue(Promise.resolve(of(mockCancelResponse)));

      const expectedGameData = stringifyObject(mockCancelResponse.balance);
      const result = await service.cancelBetEvent(mockData);

      expect(result).toEqual({ gameActionData: { ...mockData, gameData: expectedGameData } });
    });

    it('should return a message error on the gameData response', async () => {
      const mockPayload = mockGameRequestWithResponsePayload(GameEngineActionType.RETRY_CANCEL_BET);
      const mockData = mockGameActionData(GameEngineActionType.RETRY_CANCEL_BET, mockPayload);

      const errorData = {
        error: { errorCode: 500, description: UNAVAILABLE, errorPayload: {}, errorMessage: UNAVAILABLE },
      };

      jest.spyOn(roundService, 'cancelBetObservable').mockReturnValue(Promise.resolve(of(errorData)));

      const result = await service.cancelBetEvent(mockData);

      expect(result).toEqual(errorData);
    });

    it('should handle errors correctly', async () => {
      const mockPayload = mockGameRequestWithResponsePayload(GameEngineActionType.RETRY_CANCEL_BET);
      const mockData = mockGameActionData(GameEngineActionType.RETRY_CANCEL_BET, mockPayload);

      jest.spyOn(roundService, 'cancelBetObservable').mockReturnValue(Promise.reject(new Error('Test Error')));

      await expect(service.cancelBetEvent(mockData)).rejects.toThrow('Test Error');
    });
  });

  describe('endGameEvent', () => {
    it('should process data correctly on success', async () => {
      const mockPayload = mockGameRequestWithResponsePayload(GameEngineActionType.END_GAME);
      const mockGameActionDataRequest = mockGameActionData(GameEngineActionType.END_GAME, mockPayload);

      const mockGameActionDataResponse: GameActionDataResponse = {
        gameActionData: {
          gameId: mockGameActionDataRequest.gameId,
          sessionId: mockGameActionDataRequest.sessionId,
          gameData: stringifyObject({ action: mockPayload.action }),
          gameVersion: '1.0',
          currencyCode: 'USD',
        },
      };

      jest
        .spyOn(roundService, 'endGameObservable')
        .mockReturnValue(Promise.resolve(of({ ...mockGameActionDataResponse })));
      const result = await service.endGameEvent(mockGameActionDataRequest);
      expect(result).toEqual(mockGameActionDataResponse);
    });

    it('should handle errors correctly', async () => {
      const mockPayload = mockGameRequestWithResponsePayload(GameEngineActionType.END_GAME);
      const mockGameActionDataRequest = mockGameActionData(GameEngineActionType.END_GAME, mockPayload);

      jest.spyOn(roundService, 'endGameObservable').mockReturnValue(Promise.reject(new Error('Test Error')));

      await expect(service.endGameEvent(mockGameActionDataRequest)).rejects.toThrow('Test Error');
    });
  });
});
