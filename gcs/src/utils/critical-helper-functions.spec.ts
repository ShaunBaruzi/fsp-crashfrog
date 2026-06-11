import {
  ExecuteBetMathResponse,
  ExecuteEndGameMathResponse,
  ExecuteStepMathResponse,
  GetStartupDataResponse,
} from '@flutter-global/fsp-platform-proto/dist/v1.0/math-engine';
import { defaultMissingValues, prepareResponseObject } from './critical-helper-functions';
import { ACTION, RESPONSE_DEFAULT } from './common.constants';
import { GameStateContext } from 'src/interface/interface';

it('should execute getStartupData defaulting method', () => {
  const startUpMathResponse = {};

  defaultMissingValues(startUpMathResponse as GetStartupDataResponse, ACTION.GET_STARTUP_DATA);

  expect((startUpMathResponse as GetStartupDataResponse).mathState).toBe(RESPONSE_DEFAULT.mathState);
  expect((startUpMathResponse as GetStartupDataResponse).gameData).toBe(RESPONSE_DEFAULT.gameData);
});

it('should execute bet defaulting method', () => {
  const betMathResponse = {};

  defaultMissingValues(betMathResponse as ExecuteBetMathResponse, ACTION.BET);

  expect((betMathResponse as ExecuteBetMathResponse).mathState).toBe(RESPONSE_DEFAULT.mathState);
  expect((betMathResponse as ExecuteBetMathResponse).gameData).toBe(RESPONSE_DEFAULT.gameData);
  expect((betMathResponse as ExecuteBetMathResponse).win).toBe(RESPONSE_DEFAULT.win);
  expect((betMathResponse as ExecuteBetMathResponse).cashOut).toBe(RESPONSE_DEFAULT.cashOut);
});

it('should execute step defaulting method', () => {
  const stepMathResponse = {};

  defaultMissingValues(stepMathResponse as ExecuteStepMathResponse, ACTION.STEP);

  expect((stepMathResponse as ExecuteStepMathResponse).mathState).toBe(RESPONSE_DEFAULT.mathState);
  expect((stepMathResponse as ExecuteStepMathResponse).gameData).toBe(RESPONSE_DEFAULT.gameData);
  expect((stepMathResponse as ExecuteStepMathResponse).win).toBe(RESPONSE_DEFAULT.win);
  expect((stepMathResponse as ExecuteStepMathResponse).cashOut).toBe(RESPONSE_DEFAULT.cashOut);
});

it('should execute endGame defaulting method', () => {
  const endGameResponse = {};

  defaultMissingValues(endGameResponse as ExecuteEndGameMathResponse, ACTION.END_GAME);

  expect((endGameResponse as ExecuteEndGameMathResponse).mathState).toBe(RESPONSE_DEFAULT.mathState);
  expect((endGameResponse as ExecuteEndGameMathResponse).gameData).toBe(RESPONSE_DEFAULT.gameData);
  expect((endGameResponse as ExecuteEndGameMathResponse).win).toBe(RESPONSE_DEFAULT.win);
});

it('should prepare and build the response object sent to the client', () => {
  const round = {
    gameState: {
      cashOut: true,
      credits: '1000',
      winAmount: '200',
      gameConfig: { maxBetValue: '300' },
    },
    gameDataToClient: '{reels: [[1,1,1], [2,2,2], [3,3,3]]}',
  };

  const result = prepareResponseObject(round as unknown as GameStateContext);

  expect(result.cashOut).toBe(round.gameState.cashOut);
  expect(result.credits).toBe(round.gameState.credits);
  expect(result.config).toBe(round.gameState.gameConfig);
  expect(result.win).toBe(round.gameState.winAmount);
  expect(result.gameData).toBe(round.gameDataToClient);
});
