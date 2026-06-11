export interface Error {
  message: string;
  code: number;
  type: ErrorType;
}

export type ErrorType = 'RNGError' | 'BetError' | 'UnknownError';

export interface NumberInterval {
  min: number;
  max: number;
}

export type HighLowBetMathRequest = {
  number: number;
  isHighGuess: boolean;
  betAmount: number;
};
