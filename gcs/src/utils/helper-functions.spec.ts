import {
  validateSessionId,
  validateEntityExistence,
  validateGameDataFormat,
  getLastTransactionalData,
  prepareInitialJackpotStateObject,
} from './helper-functions';
import { RpcException } from '@nestjs/microservices';
import { GcsErrorResponse } from '../interface/interface';
import { EMPTY_DESCRIPTION, INVALID_JACKPOT_CONFIGURATION } from 'src/exception/grpc-exception.constants';
import { GameSessionStateSnapshot } from '@flutter-global/fsp-platform-proto/dist/v1.0/game-state';
import { mockJackpotConfig } from './jest-mock.constants';

describe('helper-functions file', () => {
  /**
   * Error cases
   */
  it('should throw CustomInvalidArgumentError when getting an undefined sessionId', () => {
    try {
      validateSessionId(undefined);
    } catch (err) {
      const rpcException = err as GcsErrorResponse;
      expect(rpcException).toBeInstanceOf(RpcException);
      if (rpcException.error) {
        expect(rpcException.error.description).toBe(EMPTY_DESCRIPTION);
        expect(rpcException.error.errorCode).toBe(400);
      }
    }
  });

  it('should throw CustomNotFoundError with specified error message when the entity does not exist', () => {
    try {
      validateEntityExistence({}, 'Error message!');
    } catch (err) {
      const rpcException = err as GcsErrorResponse;
      expect(rpcException).toBeInstanceOf(RpcException);
      if (rpcException.error) {
        expect(rpcException.error.description).toBe('Error message!');
        expect(rpcException.error.errorCode).toBe(404);
      }
    }
  });

  it("should throw an invalid input with an empty description if there's no sessionId provided", () => {
    try {
      validateSessionId(undefined);
    } catch (err) {
      const rpcException = err as GcsErrorResponse;
      expect(rpcException).toBeInstanceOf(RpcException);
      if (rpcException.error) {
        expect(rpcException.error.description).toBe(EMPTY_DESCRIPTION);
      }
    }
  });

  it('should throw an invalid input with an empty description if it cannot parse the gameData', () => {
    try {
      validateGameDataFormat('no JSON');
    } catch (err) {
      const rpcException = err as GcsErrorResponse;
      expect(rpcException).toBeInstanceOf(Error);
      if (rpcException.error) {
        expect(rpcException.error.description).toBe(EMPTY_DESCRIPTION);
      }
    }
  });

  it('should throw an invalid input with an empty description if it cannot parse the gameData', () => {
    try {
      // @ts-expect-error - requires invalid data to verify error handling
      validateGameDataFormat(undefined);
    } catch (err) {
      const rpcException = err as GcsErrorResponse;
      expect(rpcException).toBeInstanceOf(Error);
      if (rpcException.error) {
        expect(rpcException.error.description).toBe(EMPTY_DESCRIPTION);
      }
    }
  });

  it('should return undefined if no transactional data exists on the round object', () => {
    const roundData = { transationalData: undefined } as unknown as GameSessionStateSnapshot;

    const result = getLastTransactionalData(roundData);
    expect(result).toBe(undefined);
  });

  describe('prepareInitialJackpotStateObject', () => {
    it('should return a valid JackpotStateObject when gameConfig contains valid jackpot configuration', () => {
      const gameConfig = {
        jackpot: JSON.stringify(mockJackpotConfig),
      };

      const result = prepareInitialJackpotStateObject(gameConfig);

      expect(result).toEqual({
        themeId: mockJackpotConfig.themeId,
        currencyExchangeRate: mockJackpotConfig.currencyExchangeRate,
        winResult: [],
        shouldSettleJackpot: false,
        currencyCode: mockJackpotConfig.themeCurrencyCode,
      });
    });

    it('should throw RpcException when themeId is missing from jackpot config', () => {
      const gameConfig = {
        jackpot: JSON.stringify({
          ...mockJackpotConfig,
          themeId: undefined,
        }),
      };

      try {
        prepareInitialJackpotStateObject(gameConfig);
      } catch (err) {
        const rpcException = err as GcsErrorResponse;
        expect(rpcException).toBeInstanceOf(RpcException);
        if (rpcException.error) {
          expect(rpcException.error.description).toBe(INVALID_JACKPOT_CONFIGURATION);
        }
      }
    });

    it('should throw RpcException when currencyExchangeRate is missing from jackpot config', () => {
      const gameConfig = {
        jackpot: JSON.stringify({
          ...mockJackpotConfig,
          currencyExchangeRate: undefined,
        }),
      };

      try {
        prepareInitialJackpotStateObject(gameConfig);
      } catch (err) {
        const rpcException = err as GcsErrorResponse;
        expect(rpcException).toBeInstanceOf(RpcException);
        if (rpcException.error) {
          expect(rpcException.error.description).toBe(INVALID_JACKPOT_CONFIGURATION);
        }
      }
    });

    it('should throw RpcException when jackpot key is not present in gameConfig (defaults to empty object)', () => {
      const gameConfig = {} as { [key: string]: string };

      expect(() => prepareInitialJackpotStateObject(gameConfig)).toThrow(RpcException);
    });
  });
});
