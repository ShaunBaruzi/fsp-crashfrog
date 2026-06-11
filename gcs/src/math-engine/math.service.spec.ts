import { MathService } from '../math-engine/math.service';
import { TestModule } from '../../src/utils/fsm-test-module';
import {
  MockClsService,
  mockEndGameRequest,
  mockEndGameResponse,
  mockExecuteBetMathResponse,
  mockExecuteStepMathResponse,
  mockPlaceBetRequest,
  mockStartUpDataRequest,
  mockStartUpDataResponse,
  mockStepRequest,
} from '../utils/jest-mock.constants';
import { GameMathService } from './game-math.service';
import { RpcException } from '@nestjs/microservices';
import { MetadataStorage } from 'src/metadata-storage/metadata-storage.service';
import { ClsService } from 'nestjs-cls';
import { CoreLogger } from '@flutter-global/fsp-core-common';

describe('MathService', () => {
  let mathService: MathService;
  let grpcMathService: GameMathService;
  let logger: jest.SpyInstance;

  beforeEach(async () => {
    const module = await TestModule();
    const clsService = new MockClsService();

    logger = jest.spyOn(CoreLogger.prototype, 'error').mockImplementation();

    grpcMathService = module.get<GameMathService>(GameMathService);
    mathService = new MathService(
      grpcMathService,
      new MetadataStorage(clsService as unknown as ClsService),
      new CoreLogger()
    );

    jest.spyOn(grpcMathService, 'getStartupData').mockResolvedValue(mockStartUpDataResponse);
    jest.spyOn(grpcMathService, 'bet').mockResolvedValue(mockExecuteBetMathResponse);
  });

  it('should be defined', () => {
    expect(mathService).toBeDefined();
  });

  describe('getStartupData', () => {
    it('should call getStartupData', async () => {
      const response = await mathService.getStartupData(mockStartUpDataRequest, 'sessionId');

      expect(grpcMathService.getStartupData).toHaveBeenCalled();

      expect(grpcMathService.getStartupData).toHaveBeenCalledWith(mockStartUpDataRequest, expect.anything());

      expect(grpcMathService.getStartupData).toHaveBeenCalledTimes(1);

      expect(response).toEqual(mockStartUpDataResponse);
    });

    it('should log an error and throw RpcException for a nested common RPC exception', async () => {
      const errorObject = {
        error: {
          code: 13,
          message: 'Common RPC error',
        },
      };

      jest.spyOn(grpcMathService, 'getStartupData').mockRejectedValue(errorObject);

      await expect(mathService.getStartupData(mockStartUpDataRequest, 'sessionId')).rejects.toThrow(
        new RpcException({ code: errorObject.error.code, message: errorObject.error.message })
      );

      expect(logger).toHaveBeenCalledWith(`Error while fetching the math startup data.`, {
        context: { playerId: undefined },
        err: errorObject,
      });
      expect(logger).toHaveBeenCalledWith(`Error thrown from the 'MathService.getStartupData' method.`, {
        err: errorObject,
      });
    });

    it('should log an error and throw RpcException for an unknown error', async () => {
      const errorObject = new Error('Unknown error');

      jest.spyOn(grpcMathService, 'getStartupData').mockRejectedValue(errorObject);

      await expect(mathService.getStartupData(mockStartUpDataRequest, 'sessionId')).rejects.toThrow(
        new RpcException(errorObject)
      );

      expect(logger).toHaveBeenCalledWith(`Error while fetching the math startup data.`, {
        context: { playerId: undefined },
        err: errorObject,
      });
      expect(logger).toHaveBeenCalledWith(`Error thrown from the 'MathService.getStartupData' method.`, {
        err: errorObject,
      });
      expect(grpcMathService.getStartupData).toHaveBeenCalledWith(mockStartUpDataRequest, expect.anything());
      expect(grpcMathService.getStartupData).toHaveBeenCalledTimes(1);
    });
  });

  describe('bet', () => {
    it('should call bet', async () => {
      const response = await mathService.bet(mockPlaceBetRequest, 'sessionId');

      expect(grpcMathService.bet).toHaveBeenCalled();

      expect(grpcMathService.bet).toHaveBeenCalledWith(mockPlaceBetRequest, expect.anything());

      expect(grpcMathService.bet).toHaveBeenCalledTimes(1);

      expect(response).toEqual(mockExecuteBetMathResponse);
    });

    it('should log an error and throw RpcException for a nested common RPC exception', async () => {
      const errorObject = {
        error: {
          code: 13,
          message: 'Common RPC error',
        },
      };

      jest.spyOn(grpcMathService, 'bet').mockRejectedValue(errorObject);

      await expect(mathService.bet(mockPlaceBetRequest, 'sessionId')).rejects.toThrow(
        new RpcException({ code: errorObject.error.code, message: errorObject.error.message })
      );

      expect(logger).toHaveBeenCalledWith(`Error while executing the bet math logic.`, {
        context: { playerId: undefined },
        err: errorObject,
      });
      expect(logger).toHaveBeenCalledWith(`Error thrown from the 'MathService.bet' method.`, { err: errorObject });
    });

    it('should log an error and throw RpcException for an unknown error', async () => {
      const errorObject = new Error('Unknown error');

      jest.spyOn(grpcMathService, 'bet').mockRejectedValue(errorObject);

      await expect(mathService.bet(mockPlaceBetRequest, 'sessionId')).rejects.toThrow(new RpcException(errorObject));

      expect(logger).toHaveBeenCalledWith(`Error while executing the bet math logic.`, {
        context: { playerId: undefined },
        err: errorObject,
      });
      expect(logger).toHaveBeenCalledWith(`Error thrown from the 'MathService.bet' method.`, { err: errorObject });
      expect(grpcMathService.bet).toHaveBeenCalledWith(mockPlaceBetRequest, expect.anything());
      expect(grpcMathService.bet).toHaveBeenCalledTimes(1);
    });
  });

  describe('step', () => {
    it('should call step', async () => {
      const response = await mathService.step(mockStepRequest, 'sessionId');

      expect(grpcMathService.step).toHaveBeenCalled();

      expect(grpcMathService.step).toHaveBeenCalledWith(mockStepRequest, expect.anything());

      expect(grpcMathService.step).toHaveBeenCalledTimes(1);

      expect(response).toEqual(mockExecuteStepMathResponse);
    });

    it('should log an error and throw RpcException for a nested common RPC exception', async () => {
      const errorObject = {
        error: {
          code: 13,
          message: 'Common RPC error',
        },
      };

      jest.spyOn(grpcMathService, 'step').mockRejectedValue(errorObject);

      await expect(mathService.step(mockStepRequest, 'sessionId')).rejects.toThrow(
        new RpcException({ code: errorObject.error.code, message: errorObject.error.message })
      );

      expect(logger).toHaveBeenCalledWith(`Error while executing the step math logic.`, {
        context: { playerId: undefined },
        err: errorObject,
      });
      expect(logger).toHaveBeenCalledWith(`Error thrown from the 'MathService.step' method.`, { err: errorObject });
    });

    it('should log an error and throw RpcException for an unknown error', async () => {
      const errorObject = new Error('Unknown error');

      jest.spyOn(grpcMathService, 'step').mockRejectedValue(errorObject);

      await expect(mathService.step(mockStepRequest, 'sessionId')).rejects.toThrow(new RpcException(errorObject));

      expect(logger).toHaveBeenCalledWith(`Error while executing the step math logic.`, {
        context: { playerId: undefined },
        err: errorObject,
      });
      expect(logger).toHaveBeenCalledWith(`Error thrown from the 'MathService.step' method.`, { err: errorObject });
      expect(grpcMathService.step).toHaveBeenCalledWith(mockStepRequest, expect.anything());
      expect(grpcMathService.step).toHaveBeenCalledTimes(1);
    });
  });

  describe('endGame', () => {
    it('should call endGame', async () => {
      const response = await mathService.endGame(mockEndGameRequest, 'sessionId');

      expect(grpcMathService.endGame).toHaveBeenCalled();

      expect(grpcMathService.endGame).toHaveBeenCalledWith(mockEndGameRequest, expect.anything());

      expect(grpcMathService.endGame).toHaveBeenCalledTimes(1);

      expect(response).toEqual(mockEndGameResponse);
    });

    it('should log an error and throw RpcException for a nested common RPC exception', async () => {
      const errorObject = {
        error: {
          code: 13,
          message: 'Common RPC error',
        },
      };

      jest.spyOn(grpcMathService, 'endGame').mockRejectedValue(errorObject);

      await expect(mathService.endGame(mockEndGameRequest, 'sessionId')).rejects.toThrow(
        new RpcException({ code: errorObject.error.code, message: errorObject.error.message })
      );

      expect(logger).toHaveBeenCalledWith(`Error while executing the end game math logic.`, {
        context: { playerId: undefined },
        err: errorObject,
      });
      expect(logger).toHaveBeenCalledWith(`Error thrown from the 'MathService.endGame' method.`, { err: errorObject });
    });

    it('should log an error and throw RpcException for an unknown error', async () => {
      const errorObject = new Error('Unknown error');

      jest.spyOn(grpcMathService, 'endGame').mockRejectedValue(errorObject);

      await expect(mathService.endGame(mockEndGameRequest, 'sessionId')).rejects.toThrow(new RpcException(errorObject));

      expect(logger).toHaveBeenCalledWith(`Error while executing the end game math logic.`, {
        context: { playerId: undefined },
        err: errorObject,
      });
      expect(logger).toHaveBeenCalledWith(`Error thrown from the 'MathService.endGame' method.`, { err: errorObject });
      expect(grpcMathService.endGame).toHaveBeenCalledWith(mockEndGameRequest, expect.anything());
      expect(grpcMathService.endGame).toHaveBeenCalledTimes(1);
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });
});
