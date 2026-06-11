import { GameState } from 'src/interface/interface';

export const SESSION_BALANCE_ROUTE = 'sessionBalance';
export const WAGER_ROUTE = 'wager';
export const END_WAGER_ROUTE = 'endwager';
export const HEALTH_ROUTE = 'health';
export const MACHINE_FACTORY = 'MACHINE_FACTORY';
export const ERROR_MAPPER: { [key: number]: number } = {
  0: 200,
  1: 499,
  2: 500,
  3: 400,
  4: 504,
  5: 404,
  6: 409,
  7: 403,
  8: 429,
  9: 400,
  10: 409,
  11: 400,
  12: 501,
  13: 500,
  14: 503,
  15: 500,
  16: 401,
};
export const ACTION = {
  GET_STARTUP_DATA: 'getStartupData',
  BET: 'bet',
  STEP: 'step',
  END_GAME: 'endGame',
};

export const RESPONSE_DEFAULT = {
  cashOut: false,
  gameData: JSON.stringify({}),
  mathState: JSON.stringify({}),
  win: 0,
};

export const BET_NOT_PROCESSED_ERROR = 'BET_NOT_PROCESSED_ERROR';

export const FINAL_STATES = [
  GameState.roundOver,
  GameState.ready,
  GameState.betPlaced,
  GameState.running,
  GameState.betError,
  GameState.startError,
  GameState.stepError,
  GameState.settleError,
  GameState.gameOver,
];
