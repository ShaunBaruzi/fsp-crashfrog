import { StateMachineService } from '../state-machine/state-machine.service';
import { ClientEventResponse, GameContext, GcsErrorResponse, MachineEvent } from '../interface/interface';
import {
  mockGameSessionStateSnapshot,
  mockPlaceBetData,
  mockPlaceBetDataResponse,
  mockStartUpDataRequest,
  mockGameStateContext,
  mockSettleBetEvent,
  metadataStorageMock,
} from '../utils/jest-mock.constants';
import { TestModule } from '../utils/fsm-test-module';
import { stringifyObject } from '../utils/helper-functions';
import { MetadataStorage } from 'src/metadata-storage/metadata-storage.service';
import { CycleState, WageringState } from '@flutter-global/fsp-platform-proto/dist/v1.0/game-state';
import { MathService } from 'src/math-engine/math.service';
import { BehaviorSubject } from 'rxjs';
import { EndGameRequest } from '@flutter-global/fsp-platform-proto/dist/v1.0/game-engine';

describe('StateMachineService', () => {
  let service: StateMachineService;
  let mathService: MathService;

  beforeEach(async () => {
    const module = await TestModule();

    const metadataStorage = module.get<MetadataStorage>(MetadataStorage);
    metadataStorage.metadataProperties = metadataStorageMock.metadataProperties;
    service = module.get<StateMachineService>(StateMachineService);
    mathService = module.get<MathService>(MathService);
  });

  it('should call the initMath() service function', async () => {
    const payload = mockStartUpDataRequest;
    const stored = new BehaviorSubject<boolean>(false);

    const gameContext: GameContext = {
      round: mockGameStateContext,
      payload,
      stored,
    };

    const result = await service.initMath(gameContext);

    expect(result).toBeDefined();
    expect(result.mathState).toBeDefined();
    expect(result.gameData).toBeDefined();
  });

  it('should call the balance() service function', async () => {
    const stored = new BehaviorSubject<boolean>(false);

    const gameContext: GameContext = {
      round: mockGameStateContext,
      stored,
    };

    const result = await service.balance(gameContext);

    expect(result.balance).toBeDefined();
    expect(result.balance?.balance).toBeDefined();
  });

  it('should call the placeBet() service function', async () => {
    const stored = new BehaviorSubject<boolean>(false);

    const gameContext: GameContext = {
      round: mockGameStateContext,
      stored,
    };

    const result = await service.placeBet(gameContext);

    expect(result.balance).toBeDefined();
    expect(result.balance?.balance).toBeDefined();
  });

  it('should call the betDraw() service function', async () => {
    const payload = mockPlaceBetData.betData;
    const stored = new BehaviorSubject<boolean>(false);

    const gameContext: GameContext = {
      round: mockGameStateContext,
      payload,
      stored,
    };

    const result = await service.betDraw(gameContext);

    expect(result).toBeDefined();
    expect(result.win).toBeDefined();
    expect(result.cashOut).toBeDefined();
    expect(result.mathState).toBeDefined();
    expect(result.gameData).toBeDefined();
  });

  it('should call the settleBet() service function', async () => {
    const payload = mockPlaceBetData.betData;
    const round = mockGameSessionStateSnapshot;
    round.gameDataToClient = stringifyObject(mockPlaceBetDataResponse);
    const stored = new BehaviorSubject<boolean>(false);

    const gameContext: GameContext = {
      round: mockGameStateContext,
      payload,
      stored,
    };

    const result = await service.settleBet(gameContext, mockSettleBetEvent as unknown as MachineEvent);

    expect(result).toBeDefined();
    expect(result).toHaveProperty('balance');
    expect(result.balance).toHaveProperty('balance');
  });

  it('should call the endGame() service function', async () => {
    const stored = new BehaviorSubject<boolean>(false);

    const gameContext: GameContext = {
      payload: {
        gameId: 'test-game-id',
        gameVersion: '1.0',
        currencyCode: 'USD',
      } as EndGameRequest,
      round: mockGameStateContext,
      stored,
    };

    const mathServiceSpy = jest.spyOn(mathService, 'endGame');

    const result = await service.endGame(gameContext);

    expect(result).toBeDefined();
    expect(result).toHaveProperty('gameData');
    expect(result).toHaveProperty('mathState');
    expect(result).toHaveProperty('win');
    expect(mathServiceSpy).toHaveBeenCalled();
  });

  it('should validate setCycleStateOnLastState method on WageringState of Open', () => {
    const result = service.setCycleStateOnLastState(mockGameStateContext, 'balance');
    expect(result).toBe(null);
  });

  it('should validate setCycleStateOnLastState method on WageringState of Closing', () => {
    mockGameStateContext.wageringState = 'Closing' as unknown as WageringState;

    const result = service.setCycleStateOnLastState(mockGameStateContext, 'betError');
    expect(result).toEqual(CycleState.CycleClosed);
  });

  it('should validate prepareResponse method', async () => {
    const stored = new BehaviorSubject<boolean>(false);

    const gameContext: GameContext = {
      round: mockGameStateContext,
      stored,
    };

    const result = (await service.prepareResponse(
      gameContext,
      mockSettleBetEvent as unknown as MachineEvent
    )) as ClientEventResponse;

    expect(result.cashOut).toEqual(gameContext.round.gameState.cashOut);
    expect(result.credits).toEqual(gameContext.round.gameState.credits);
    expect(result.win).toEqual(gameContext.round.gameState.winAmount);
    expect(result.gameData).toEqual(gameContext.round.gameDataToClient);
    expect(result.config).toEqual(gameContext.round.gameState.gameConfig);
  });

  it('should validate prepareResponse method on error', async () => {
    const stored = new BehaviorSubject<boolean>(false);

    const gameContext: GameContext = {
      round: mockGameStateContext,
      stored,
    };

    const eventError = { error: { errorCode: 500, errorMessage: 'INTERNAL', description: 'Internal server error' } };

    const result = (await service.prepareResponse(gameContext, {
      ...mockSettleBetEvent,
      data: eventError,
    } as unknown as MachineEvent)) as GcsErrorResponse;

    expect(result.error?.errorCode).toEqual(eventError.error.errorCode);
    expect(result.error?.description).toEqual(eventError.error.description);
    expect(result.error?.errorMessage).toEqual(eventError.error.errorMessage);
  });
});
