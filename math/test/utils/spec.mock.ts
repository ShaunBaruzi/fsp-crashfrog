import {
  ExecuteEndGameMathRequest,
  ExecuteBetMathRequest,
} from '@flutter-global/fsp-platform-proto/dist/v1.0/math-engine';
import { MetadataOptions } from '@grpc/grpc-js';

export const mockRngService = {
  get: jest.fn().mockImplementation(() => {
    return Math.floor(Math.random() * 10) + 1;
  }),
};

export const mockBetMathRequest: ExecuteBetMathRequest = {
  gameData: JSON.stringify({ number: 5, isHighGuess: false, cashout: false }),
  mathState: '{ "number": 5 }',
  buyIn: true,
  bet: 10,
};

export const mockEndGameRequest: ExecuteEndGameMathRequest = {
  mathState: '{}',
};

export class MockMetadataStorage {
  public _metadataProperties!: MetadataOptions;

  set operatorContext(value: MetadataOptions) {
    this._metadataProperties = value;
  }

  get operatorContext(): MetadataOptions {
    return this._metadataProperties;
  }
}
