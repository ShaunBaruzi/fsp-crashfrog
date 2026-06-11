import { Test, TestingModule } from '@nestjs/testing';
import { RoundService } from '../round/round.service';
import { StateManagerService } from '../state-manager/state-manager.service';
import { MACHINE_FACTORY } from '../utils/common.constants';
import {
  mockCancelBetData,
  mockGameRequestData,
  mockGameStateContext,
  mockGameStateResponse,
  mockPlaceBetData,
  mockSettleBetData,
  mockStartUpDataRequest,
  mockStepDrawDataResponse,
  mockGameConfiguration,
  mockStepDrawDataRequest,
  mockGameStateContextGameEngine,
  mockGameSessionStateSnapshot,
  mockEngineEndGameRequest,
  mockJackpotConfig,
} from '../utils/jest-mock.constants';
import { lastValueFrom, of, throwError } from 'rxjs';
import {
  CycleState,
  GetGameSessionStateResponse,
  WageringState,
} from '@flutter-global/fsp-platform-proto/dist/v1.0/game-state';
import { CustomRpcException, GameMachineCreator, GameState, GcsErrorResponse } from '../interface/interface';
import { EMPTY_DESCRIPTION, NO_ROUND } from '../exception/grpc-exception.constants';
import { RpcException } from '@nestjs/microservices';
import {
  CustomInvalidArgumentError,
  CustomNotFoundError,
} from '@flutter-global/fsp-core-common/dist/utils/errors/grpc-error';
import { MockCoreLogger } from 'src/utils/fsm-test-module';
import { SessionManagerService } from 'src/session-manager/session-manager.service';
import { ConfigService } from '@nestjs/config';
import * as helperFunctions from '../utils/helper-functions';

describe('RoundService', () => {
  let service: RoundService;
  let grpcStateService: StateManagerService;
  let sessionManagerService: SessionManagerService;
  let configService: ConfigService;
  let createGameMachineMock: jest.Mock;
  const mockSendEvent = jest.fn();
  const mockStop = jest.fn();
  const mockMachineCreator: GameMachineCreator = jest.fn().mockReturnValue({
    sendEvent: mockSendEvent,
    stop: mockStop,
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    createGameMachineMock = jest.fn(() => ({
      sendEvent: jest.fn().mockReturnValue(of({ round: mockGameSessionStateSnapshot })),
      stop: jest.fn(),
    }));

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RoundService,
        {
          provide: StateManagerService,
          useValue: {
            createRound: jest.fn(),
            findLastStateBySessionId: jest.fn(),
          },
        },
        {
          provide: SessionManagerService,
          useValue: {
            findSessionConfigurationsBySessionId: jest.fn(),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn().mockReturnValue({ isJackpotGame: false, jackpotEngineEndpoint: '' }),
          },
        },
        {
          provide: MACHINE_FACTORY,
          useValue: createGameMachineMock,
        },
        {
          provide: 'CORE_LOGGER',
          useClass: MockCoreLogger,
        },
      ],
    }).compile();

    service = module.get<RoundService>(RoundService);
    grpcStateService = module.get<StateManagerService>(StateManagerService);
    sessionManagerService = module.get<SessionManagerService>(SessionManagerService);
    configService = module.get<ConfigService>(ConfigService);

    jest.spyOn(grpcStateService, 'createRound').mockResolvedValue();
    jest.spyOn(grpcStateService, 'findLastStateBySessionId').mockResolvedValue(mockGameStateResponse);
    jest.spyOn(sessionManagerService, 'findSessionConfigurationsBySessionId').mockResolvedValue({
      gameClientConfiguration: 'gameClientConfig',
      gameClientConfigurationStudio: 'gameClientConfigStudio',
      gameConfiguration: 'gameConfig',
      gameConfigurationStudio: 'gameConfigStudio',
      platformConfiguration: 'platformConfig',
    });
  });

  // Start Round Observable
  describe('startRoundObservable', () => {
    it('should call createGameMachineMock', async () => {
      const result = await service.startRoundObservable(mockGameRequestData, mockGameStateContext);

      result.subscribe({
        next: response => {
          expect(response).toBeTruthy();
        },
      });

      expect(createGameMachineMock).toHaveBeenCalled();
    });

    it('should throw if mockGameStateContext is not provided', async () => {
      // @ts-expect-error - Testing for invalid input
      const result = service.startRoundObservable(mockGameRequestData, undefined, mockStartUpDataRequest);
      await expect(result).rejects.toThrow(new RpcException(CustomInvalidArgumentError(EMPTY_DESCRIPTION)));
    });

    it('should throw if gameConfig is undefined', async () => {
      const result = service.startRoundObservable(mockGameRequestData, mockGameStateContext);

      // @ts-expect-error - Testing for invalid input
      jest.spyOn(sessionManagerService, 'findSessionConfigurationsBySessionId').mockResolvedValue(undefined);
      jest.spyOn(service, 'getLastState').mockResolvedValue(undefined);

      await expect(result).rejects.toThrow();
    });

    it('should throw when session configurations are empty', async () => {
      const round = {
        ...mockGameStateContext,
        sessionId: 'invalid',
        gameId: 'invalid',
      };

      const result = service.startRoundObservable(mockGameRequestData, round);

      jest.spyOn(sessionManagerService, 'findSessionConfigurationsBySessionId').mockResolvedValue({
        gameClientConfiguration: '',
        gameClientConfigurationStudio: '',
        gameConfiguration: '',
        gameConfigurationStudio: '',
        platformConfiguration: '',
      });
      jest.spyOn(service, 'getLastState').mockResolvedValue(undefined);

      await expect(result).rejects.toThrow();
    });

    it('should throw  CustomInvalidArgumentError if gameConfig is undefined', async () => {
      const result = service.startRoundObservable(mockGameRequestData, mockGameStateContext);
      jest.spyOn(service, 'getLastState').mockResolvedValue({
        ...mockGameStateContext,
        gameState: {
          ...mockGameStateContext.gameState,
          gameConfig: undefined,
        },
      });

      await expect(result).rejects.toThrow();
      jest.spyOn(service, 'getLastState').mockResolvedValue(undefined);
    });

    it('should set jackpotStateData when isJackpotGame is true and round has no jackpotStateData', async () => {
      const gameConfig = {
        jackpot: JSON.stringify(mockJackpotConfig),
      };

      jest.spyOn(service, 'getLastState').mockResolvedValue({
        ...mockGameStateContext,
        gameState: { ...mockGameStateContext.gameState, gameConfig },
      });
      jest.spyOn(configService, 'get').mockReturnValue({ isJackpotGame: true, jackpotEngineEndpoint: '' });

      const result = await service.startRoundObservable(mockGameRequestData, mockGameStateContext);

      result.subscribe({
        next: response => {
          expect(response).toBeTruthy();
        },
      });

      expect(createGameMachineMock).toHaveBeenCalled();
    });

    it('should not override jackpotStateData when isJackpotGame is true but round already has jackpotStateData', async () => {
      jest.spyOn(service, 'getLastState').mockResolvedValue({
        ...mockGameStateContext,
        jackpotStateData: {
          themeId: mockJackpotConfig.themeId,
          currencyExchangeRate: mockJackpotConfig.currencyExchangeRate,
          winResult: [],
          shouldSettleJackpot: false,
          currencyCode: '',
        },
      });
      jest.spyOn(configService, 'get').mockReturnValue({ isJackpotGame: true, jackpotEngineEndpoint: '' });
      jest.spyOn(helperFunctions, 'prepareInitialJackpotStateObject');

      const result = await service.startRoundObservable(mockGameRequestData, mockGameStateContext);

      result.subscribe({
        next: response => {
          expect(response).toBeTruthy();
        },
      });

      expect(createGameMachineMock).toHaveBeenCalled();
      expect(helperFunctions.prepareInitialJackpotStateObject).not.toHaveBeenCalled();
    });

    it('should not set jackpotStateData when isJackpotGame is false', async () => {
      jest.spyOn(service, 'getLastState').mockResolvedValue({
        ...mockGameStateContext,
        jackpotStateData: undefined,
      });

      jest.spyOn(configService, 'get').mockReturnValue({ isJackpotGame: false, jackpotEngineEndpoint: '' });
      jest.spyOn(helperFunctions, 'prepareInitialJackpotStateObject');

      const result = await service.startRoundObservable(mockGameRequestData, mockGameStateContext);

      result.subscribe({
        next: response => {
          expect(response).toBeTruthy();
        },
      });

      expect(helperFunctions.prepareInitialJackpotStateObject).not.toHaveBeenCalled();
      expect(createGameMachineMock).toHaveBeenCalled();
    });

    it('should handle errors from machine.sendEvent', async () => {
      const round = {
        ...mockGameStateContext,
        sessionId: 'invalid',
        gameId: 'invalid',
      };
      mockGameStateContextGameEngine.gameState = JSON.parse(
        mockGameStateContextGameEngine.gameState as unknown as string
      );

      jest.spyOn(service, 'checkSessionAvailability').mockResolvedValue(undefined);
      jest.spyOn(service, 'getLastState').mockResolvedValue(mockGameStateContextGameEngine);
      jest.spyOn(sessionManagerService, 'findSessionConfigurationsBySessionId').mockResolvedValue({
        gameClientConfiguration: 'gameClientConfig',
        gameClientConfigurationStudio: 'gameClientConfigStudio',
        gameConfiguration: 'gameConfig',
        gameConfigurationStudio: 'gameConfigStudio',
        platformConfiguration: 'platformConfig',
      });
      jest.spyOn(service, 'bindRequestDataToContext').mockImplementation();

      service['createGameMachine'] = mockMachineCreator;

      mockSendEvent.mockReturnValue(throwError(() => new Error('sendEvent-error')));

      try {
        await lastValueFrom(await service.startRoundObservable(mockGameRequestData, round));
      } catch (error) {
        expect(error).toEqual(new Error('sendEvent-error'));
      }

      expect(mockSendEvent).toHaveBeenCalledWith({ type: 'START' });
    });
  });

  // Place Bet Observable
  describe('placeBetObservable', () => {
    it('should handle placing a bet and return an observable', async () => {
      const result = await service.placeBetObservable(mockPlaceBetData);

      result.subscribe({
        next: response => {
          expect(response).toBeTruthy();
        },
      });
      expect(createGameMachineMock).toHaveBeenCalled();

      await new Promise(resolve => setTimeout(resolve, 10));
    });

    it('should throw if no round is found by internal method', async () => {
      // Mock service.getLastState to return undefined
      jest.spyOn(service, 'getLastState').mockResolvedValue(undefined);

      const result = service.placeBetObservable(mockPlaceBetData);
      await expect(result).rejects.toThrow(new RpcException(CustomNotFoundError(NO_ROUND)));
    });

    it('should handle errors from machine.sendEvent', async () => {
      jest.spyOn(service, 'getLastState').mockResolvedValue(mockGameStateContextGameEngine);
      jest.spyOn(service, 'bindRequestDataToContext').mockImplementation();

      service['createGameMachine'] = mockMachineCreator;

      mockSendEvent.mockReturnValue(throwError(() => new Error('sendEvent-error')));

      try {
        await lastValueFrom(await service.placeBetObservable(mockPlaceBetData));
      } catch (error) {
        expect(error).toEqual(new Error('sendEvent-error'));
      }

      expect(mockSendEvent).toHaveBeenCalledWith({ type: 'BET' });
    });
  });

  describe('cancelBetObservable', () => {
    it('should handle cancelling a bet and return an observable', async () => {
      const result = await service.cancelBetObservable(mockCancelBetData);

      result.subscribe({
        next: response => {
          expect(response).toBeTruthy();
        },
      });
      expect(createGameMachineMock).toHaveBeenCalled();

      await new Promise(resolve => setTimeout(resolve, 10));
    });

    it('should throw if no round is found by internal method', async () => {
      jest.spyOn(service, 'getLastState').mockResolvedValue(undefined);

      const result = service.cancelBetObservable(mockCancelBetData);
      await expect(result).rejects.toThrow(new RpcException(CustomNotFoundError(NO_ROUND)));
    });

    it('should bind the request data to the context', async () => {
      const round = mockGameStateContext;

      const gameData =
        '{"action":"PLACE_BET","betData":{"amount":25,"gameData":"{\\"isHighGuess\\": true }"},"sessionId":"4dbda6b3715242b65739b657058348019bcf92d7"}';

      service.bindRequestDataToContext(round, gameData);

      expect(round.gameState).toEqual({
        ...round.gameState,
        cashOut: false,
        mathState: '{}',
      });
    });

    it('should handle errors from machine.sendEvent', async () => {
      jest.spyOn(service, 'getLastState').mockResolvedValue(mockGameStateContextGameEngine);
      jest.spyOn(service, 'bindRequestDataToContext').mockImplementation();

      service['createGameMachine'] = mockMachineCreator;

      mockSendEvent.mockReturnValue(throwError(() => new Error('sendEvent-error')));

      try {
        await lastValueFrom(await service.cancelBetObservable(mockCancelBetData));
      } catch (error) {
        expect(error).toEqual(new Error('sendEvent-error'));
      }

      expect(mockSendEvent).toHaveBeenCalledWith({ type: 'RETRY' });
    });
  });

  describe('settleBetObservable', () => {
    it('should handle settling a bet and return an observable', async () => {
      const result = await service.settleBetObservable(mockSettleBetData);

      result.subscribe({
        next: response => {
          expect(response).toBeTruthy();
        },
      });
      expect(createGameMachineMock).toHaveBeenCalled();

      await new Promise(resolve => setTimeout(resolve, 10));
    });

    it('should throw if no round is found by internal method', async () => {
      // Mock service.getLastState to return undefined
      jest.spyOn(service, 'getLastState').mockResolvedValue(undefined);

      const result = service.settleBetObservable(mockSettleBetData);
      await expect(result).rejects.toThrow(new RpcException(CustomNotFoundError(NO_ROUND)));
    });

    it('should handle errors from machine.sendEvent', async () => {
      jest.spyOn(service, 'getLastState').mockResolvedValue(mockGameStateContextGameEngine);
      jest.spyOn(service, 'bindRequestDataToContext').mockImplementation();

      service['createGameMachine'] = mockMachineCreator;

      mockSendEvent.mockReturnValue(throwError(() => new Error('sendEvent-error')));

      try {
        await lastValueFrom(await service.settleBetObservable(mockSettleBetData));
      } catch (error) {
        expect(error).toEqual(new Error('sendEvent-error'));
      }

      expect(mockSendEvent).toHaveBeenCalledWith({ type: 'RETRY' });
    });
  });

  describe('stepDrawObservable', () => {
    it('should return an Observable from stepDrawObservable', async () => {
      jest.spyOn(grpcStateService, 'findLastStateBySessionId').mockResolvedValue(mockGameStateResponse);
      createGameMachineMock.mockImplementation(() => ({
        sendEvent: jest.fn().mockReturnValue(of(mockStepDrawDataResponse)),
        stop: jest.fn(),
      }));

      const observable = await service.stepDrawObservable(mockStepDrawDataRequest);
      const expectedResponse = mockStepDrawDataResponse;

      await expect(lastValueFrom(observable)).resolves.toEqual(expectedResponse);
    });

    it('should throw error if round not found', async () => {
      try {
        jest.spyOn(service, 'getLastState').mockResolvedValue(undefined);

        await service.stepDrawObservable(mockStepDrawDataRequest);
      } catch (err) {
        const rpcException = err as GcsErrorResponse;
        expect(rpcException).toBeInstanceOf(RpcException);
        if (rpcException.error) {
          expect(rpcException.error.description).toBe('No round initialised for this game session');
          expect(rpcException.error.errorCode).toBe(404);
        }
      }
    });

    it('should handle errors from machine.sendEvent', async () => {
      jest.spyOn(service, 'getLastState').mockResolvedValue(mockGameStateContextGameEngine);
      jest.spyOn(service, 'bindRequestDataToContext').mockImplementation();

      service['createGameMachine'] = mockMachineCreator;

      mockSendEvent.mockReturnValue(throwError(() => new Error('sendEvent-error')));

      try {
        await lastValueFrom(await service.stepDrawObservable(mockStepDrawDataRequest));
      } catch (error) {
        expect(error).toEqual(new Error('sendEvent-error'));
      }

      expect(mockSendEvent).toHaveBeenCalledWith({ type: 'STEP' });
    });
  });

  describe('endGameObservable', () => {
    it('should throw error if round not found', async () => {
      try {
        jest.spyOn(service, 'getLastState').mockResolvedValue(undefined);
        await service.endGameObservable(mockEngineEndGameRequest);
      } catch (err) {
        const rpcException = err as GcsErrorResponse;
        expect(rpcException).toBeInstanceOf(RpcException);
        if (rpcException.error) {
          expect(rpcException.error.description).toBe('No round initialised for this game session');
          expect(rpcException.error.errorCode).toBe(404);
        }
      }
    });

    it('should handle errors from machine.sendEvent', async () => {
      jest.spyOn(service, 'getLastState').mockResolvedValue(mockGameStateContextGameEngine);
      jest.spyOn(service, 'bindRequestDataToContext').mockImplementation();

      service['createGameMachine'] = mockMachineCreator;

      mockSendEvent.mockReturnValue(throwError(() => new Error('sendEvent-error')));

      try {
        await lastValueFrom(await service.endGameObservable(mockEngineEndGameRequest));
      } catch (error) {
        expect(error).toEqual(new Error('sendEvent-error'));
      }

      expect(mockSendEvent).toHaveBeenCalledWith({ type: 'END' });
    });
  });

  describe('endGame', () => {
    it('should throw error if round is not found', async () => {
      try {
        jest.spyOn(service, 'getLastState').mockResolvedValue(undefined);
        await service.endGame(mockEngineEndGameRequest);
        fail('Expected function to throw an RpcException');
      } catch (err) {
        expect(err).toBeInstanceOf(RpcException);
        const { error } = err as CustomRpcException;

        expect(error?.message).toBe(NO_ROUND);
        expect(error?.code).toBe(5);
      }
    });
  });

  it('should get the round and validate session availability', async () => {
    const sessionId = '123';
    const round = mockGameStateResponse;

    jest.spyOn(grpcStateService, 'findLastStateBySessionId').mockResolvedValue(round);

    const result = await service.getSessionAndRound(sessionId, true);

    expect(result).toBeDefined();

    await new Promise(resolve => setTimeout(resolve, 10));

    expect(grpcStateService.findLastStateBySessionId).toHaveBeenCalled();
  });

  it('should fetch the last round if no cached state is found', async () => {
    const sessionId = '123';

    jest.spyOn(grpcStateService, 'findLastStateBySessionId').mockResolvedValue(mockGameStateResponse);

    const result = await service.getLastState(sessionId);

    expect(grpcStateService.findLastStateBySessionId).toHaveBeenCalled();

    expect(result).toEqual({
      ...mockGameStateContext,
      gameState: {
        ...mockGameStateContext.gameState,
        roundId: 1,
        gameConfig: mockGameConfiguration,
      },
      wageringData: undefined,
    });

    expect(result).toBeDefined();
  });

  it('should set the payload configuration', async () => {
    const payload = mockStartUpDataRequest;
    const gameConfig = { config: '{}' };

    await service.setPayloadConfiguration(payload, gameConfig);

    expect(payload.configuration).toEqual(gameConfig);
  });

  it('should return if no state is found', async () => {
    const sessionId = '123';
    const errorResponse: GetGameSessionStateResponse = {
      error: { errorCode: 404, description: 'Not found', errorPayload: {}, errorMessage: 'Not Found' },
    };

    jest.spyOn(grpcStateService, 'findLastStateBySessionId').mockResolvedValue(errorResponse);

    const result = await service.checkSessionAvailability(sessionId);

    expect(result).toBeUndefined();
  });

  it('should throw if the game state is game over', async () => {
    const sessionId = '123';

    jest.spyOn(grpcStateService, 'findLastStateBySessionId').mockResolvedValue({
      ...mockGameStateResponse,
      gameState: {
        ...mockGameStateResponse.gameState,
        gameState: JSON.stringify({ fsmState: GameState.gameOver }),
      },
    });

    const result = service.checkSessionAvailability(sessionId);

    await expect(result).rejects.toThrow();
  });

  it('should throw error if no lastRound is fetched', async () => {
    try {
      const sessionId = 'invalid';

      jest.spyOn(service, 'fetchLastRound').mockResolvedValue(undefined);

      await service.getLastState(sessionId);
    } catch (err) {
      const rpcException = err as GcsErrorResponse;
      expect(rpcException).toBeInstanceOf(RpcException);
      if (rpcException.error) {
        expect(rpcException.error.description).toBe('Specified resource was not found');
        expect(rpcException.error.errorCode).toBe(404);
      }
    }
  });

  describe('class methods', () => {
    it('should validate bumpRoundId method', () => {
      const newRound = mockGameStateContext;
      const lastRound = mockGameStateContext;
      const newRoundIdBefore = newRound.gameState.roundId;

      service.bumpRoundId(newRound, lastRound);

      expect(newRound.gameState.roundId).toEqual(newRoundIdBefore + 1);
    });

    it('should validate roundIsVoided method', () => {
      const lastRound = mockGameStateContext;

      const result = service.roundIsVoided(lastRound);

      expect(result).toEqual(lastRound.wageringState === WageringState.Voided);
    });

    it('should validate roundIsOver method', () => {
      const lastRound = mockGameStateContext;
      const expectedResult =
        lastRound.gameState.fsmState === GameState.roundOver || lastRound.cycleState === CycleState.CycleClosed;

      const result = service.roundIsOver(lastRound);

      expect(result).toEqual(expectedResult);
    });

    it('should validate bindRequestDataToContext method', () => {
      const lastRound = mockGameStateContext;
      const payload = '{}';

      service.bindRequestDataToContext(lastRound, payload);

      expect(lastRound.gameDataFromClient).toEqual(payload);
    });
  });
});
