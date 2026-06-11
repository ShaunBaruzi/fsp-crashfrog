import { ACTION, RESPONSE_DEFAULT } from './common.constants';
import {
  ExecuteBetMathResponse,
  ExecuteEndGameMathResponse,
  ExecuteStepMathResponse,
  GetStartupDataResponse,
  ClientEventResponse,
  GameStateContext,
} from 'src/interface/interface';

export function defaultGetStartupDataValues(startupData: GetStartupDataResponse): void {
  if (!startupData.mathState) {
    startupData.mathState = RESPONSE_DEFAULT.mathState;
  }

  if (!startupData.gameData) {
    startupData.gameData = RESPONSE_DEFAULT.gameData;
  }
}

export function defaultBetValues(betResponse: ExecuteBetMathResponse): void {
  if (!betResponse.cashOut) {
    betResponse.cashOut = RESPONSE_DEFAULT.cashOut;
  }

  if (!betResponse.gameData) {
    betResponse.gameData = RESPONSE_DEFAULT.gameData;
  }

  if (!betResponse.mathState) {
    betResponse.mathState = RESPONSE_DEFAULT.mathState;
  }

  if (!betResponse.win) {
    betResponse.win = RESPONSE_DEFAULT.win;
  }
}

export function defaultStepValues(stepResponse: ExecuteStepMathResponse): void {
  if (!stepResponse.gameData) {
    stepResponse.gameData = RESPONSE_DEFAULT.gameData;
  }

  if (!stepResponse.mathState) {
    stepResponse.mathState = RESPONSE_DEFAULT.mathState;
  }

  if (!stepResponse.win) {
    stepResponse.win = RESPONSE_DEFAULT.win;
  }

  if (!stepResponse.cashOut) {
    stepResponse.cashOut = RESPONSE_DEFAULT.cashOut;
  }
}

export function defaultEndGameValues(endGameResponse: ExecuteEndGameMathResponse): void {
  if (!endGameResponse.gameData) {
    endGameResponse.gameData = RESPONSE_DEFAULT.gameData;
  }

  if (!endGameResponse.mathState) {
    endGameResponse.mathState = RESPONSE_DEFAULT.mathState;
  }

  if (!endGameResponse.win) {
    endGameResponse.win = RESPONSE_DEFAULT.win;
  }
}

export function defaultMissingValues(
  mathResponse: GetStartupDataResponse | ExecuteBetMathResponse | ExecuteStepMathResponse | ExecuteEndGameMathResponse,
  action: string
): void {
  switch (action) {
    case ACTION.GET_STARTUP_DATA:
      defaultGetStartupDataValues(mathResponse as GetStartupDataResponse);
      break;
    case ACTION.BET:
      defaultBetValues(mathResponse as ExecuteBetMathResponse);
      break;
    case ACTION.STEP:
      defaultStepValues(mathResponse as ExecuteStepMathResponse);
      break;
    case ACTION.END_GAME:
      defaultEndGameValues(mathResponse as ExecuteEndGameMathResponse);
      break;
    default:
      break;
  }
}

export function DefaultMissingValues(action: string): MethodDecorator {
  return (_target: unknown, _propertyKey: string | symbol, descriptor: PropertyDescriptor) => {
    const originalMethod = descriptor.value;

    descriptor.value = async function (
      ...args: unknown[]
    ): Promise<GetStartupDataResponse | ExecuteBetMathResponse | ExecuteStepMathResponse | ExecuteEndGameMathResponse> {
      /** This is the response from the math-engine */
      const result = await originalMethod.apply(this, args);

      /** This method will default any missing values on the response to a predefined set of values */
      defaultMissingValues(result, action);

      return result;
    };

    return descriptor;
  };
}

export function prepareResponseObject(round: GameStateContext): ClientEventResponse {
  return {
    cashOut: round.gameState.cashOut as boolean,
    credits: round.gameState.credits as string,
    win: round.gameState.winAmount as string,
    gameData: round.gameDataToClient,
    config: round.gameState.gameConfig as { [key: string]: string },
  };
}
