import { mockGameActionData, mockEndGameRequest } from '../utils/jest-mock.constants';
import { GameEngineController } from '../game-engine/game-engine.controller';
import { GameEngineService } from '../game-engine/game-engine.service';
import { TestModule } from '../utils/fsm-test-module';
import { stringifyObject } from '../utils/helper-functions';
import { GameActionData, GameActionDataResponse } from '@flutter-global/fsp-platform-proto/dist/v1.0/game-engine';
import { GameEngineActionType } from '../interface/interface';
import { RoundService } from '../round/round.service';
import { of } from 'rxjs';
import { CustomInvalidArgumentError } from '@flutter-global/fsp-core-common/dist/utils/errors/grpc-error';
import { ExecuteEndGameMathResponse } from '@flutter-global/fsp-platform-proto/dist/v1.0/math-engine';
import { EMPTY_DESCRIPTION } from 'src/exception/grpc-exception.constants';

describe('GameEngineController', () => {
  let gameEngineController: GameEngineController;
  let gameEngineService: GameEngineService;
  let roundService: RoundService;

  beforeEach(async () => {
    const moduleRef = await TestModule();

    gameEngineController = moduleRef.get<GameEngineController>(GameEngineController);
    gameEngineService = moduleRef.get<GameEngineService>(GameEngineService);
    roundService = moduleRef.get<RoundService>(RoundService);
  });

  it('should throw CustomInvalidArgumentError if sessionId is not provided', async () => {
    const mockDataWithoutSessionId = {
      ...mockGameActionData(GameEngineActionType.PLACE_BET),
      sessionId: '',
      gameData: stringifyObject({ action: 'PLACE_BET' }),
    };

    await expect(gameEngineController.gameRequestWithResponse(mockDataWithoutSessionId)).resolves.toEqual({
      error: CustomInvalidArgumentError(EMPTY_DESCRIPTION),
    });
  });

  it('should return correct data for the INITIALISE action', async () => {
    const mockGameActionDataRequest = mockGameActionData(GameEngineActionType.INITIALISE);
    const mockGameActionDataResponse: GameActionDataResponse = { gameActionData: mockGameActionDataRequest };

    jest.spyOn(gameEngineService, 'initEvent').mockReturnValue(Promise.resolve(mockGameActionDataResponse));

    const result = await gameEngineController.gameRequestWithResponse(mockGameActionDataRequest);

    expect(result).toStrictEqual(mockGameActionDataResponse);
  });

  it('should return correct data for the PLACE_BET action', async () => {
    const mockGameActionDataRequest = mockGameActionData(GameEngineActionType.PLACE_BET);
    const mockGameActionDataResponse: GameActionDataResponse = { gameActionData: mockGameActionDataRequest };

    jest.spyOn(gameEngineService, 'placeBetEvent').mockReturnValue(Promise.resolve(mockGameActionDataResponse));

    const result = await gameEngineController.gameRequestWithResponse(mockGameActionDataRequest);

    expect(result).toStrictEqual(mockGameActionDataResponse);
  });

  it('should return an "Invalid action type" message on invalid action', async () => {
    const mockData = mockGameActionData('RANDOM_ACTION' as GameEngineActionType);

    const result = await gameEngineController.gameRequestWithResponse(mockData);

    expect(result).toBeDefined();
    expect(result.error).toBeDefined();
    expect(result.error).toEqual(CustomInvalidArgumentError(EMPTY_DESCRIPTION));
  });

  it('should call stepDrawEvent for STEP_DRAW action', async () => {
    const mockGameActionDataRequest = mockGameActionData(GameEngineActionType.STEP_DRAW);
    const mockGameActionDataResponse: GameActionDataResponse = { gameActionData: mockGameActionDataRequest };

    jest.spyOn(gameEngineService, 'stepDrawEvent').mockResolvedValue(mockGameActionDataResponse);

    const result = await gameEngineController.gameRequestWithResponse(mockGameActionDataRequest);

    expect(gameEngineService.stepDrawEvent).toHaveBeenCalledWith(mockGameActionDataRequest);
    expect(result).toEqual(mockGameActionDataResponse);
  });

  it('should return an error for an invalid action', async () => {
    const mockData = mockGameActionData('INVALID_ACTION' as GameEngineActionType);

    const result = await gameEngineController.gameRequestWithResponse(mockData);

    expect(result).toEqual({
      error: CustomInvalidArgumentError(EMPTY_DESCRIPTION),
    });
  });

  it('should call settleBetEvent for RETRY_SETTLE_BET action', async () => {
    const mockGameActionDataRequest = mockGameActionData(GameEngineActionType.RETRY_SETTLE_BET);
    const mockGameActionDataResponse: GameActionDataResponse = { gameActionData: mockGameActionDataRequest };

    jest.spyOn(gameEngineService, 'settleBetEvent').mockResolvedValue(mockGameActionDataResponse);

    const result = await gameEngineController.gameRequestWithResponse(mockGameActionDataRequest);

    expect(gameEngineService.settleBetEvent).toHaveBeenCalledWith(mockGameActionDataRequest);
    expect(result).toEqual(mockGameActionDataResponse);
  });

  it('should call cancelBetEvent for RETRY_CANCEL_BET action', async () => {
    const mockGameActionDataRequest = mockGameActionData(GameEngineActionType.RETRY_CANCEL_BET);
    const mockGameActionDataResponse: GameActionDataResponse = { gameActionData: mockGameActionDataRequest };

    jest.spyOn(gameEngineService, 'cancelBetEvent').mockResolvedValue(mockGameActionDataResponse);

    const result = await gameEngineController.gameRequestWithResponse(mockGameActionDataRequest);

    expect(gameEngineService.cancelBetEvent).toHaveBeenCalledWith(mockGameActionDataRequest);
    expect(result).toEqual(mockGameActionDataResponse);
  });

  it('should call endGame method of roundService for EndGame action', async () => {
    const mockEndGameData = {
      ...mockEndGameRequest,
      sessionId: 'your-session-id-here',
      gameId: '6254fd58-e70b-47b7-8c65-2c8a00b99540',
      gameVersion: '1.0.0',
      currencyCode: 'EUR',
    };

    const mockResponse: ExecuteEndGameMathResponse = {
      win: 0,
      gameData: '',
      mathState: '',
    };

    jest.spyOn(roundService, 'endGame').mockReturnValue(Promise.resolve(of(mockResponse)));

    const result = await gameEngineController.endGame(mockEndGameData);

    result.subscribe(res => {
      expect(res).toEqual(mockResponse);
    });

    expect(roundService.endGame).toHaveBeenCalledWith(mockEndGameData);
  });

  it('should handle default case in switch statement', async () => {
    const mockInvalidActionData: GameActionData = {
      gameId: 'valid-game-id',
      sessionId: 'valid-session-id',
      gameData: stringifyObject({ action: 'INVALID_ACTION' }),
      gameVersion: '1.0',
      currencyCode: 'USD',
    };

    const result = await gameEngineController.gameRequestWithResponse(mockInvalidActionData);

    expect(result).toEqual({
      error: CustomInvalidArgumentError(EMPTY_DESCRIPTION),
    });
  });
});
