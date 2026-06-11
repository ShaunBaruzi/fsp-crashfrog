import { CasinoService } from '../casino/casino.service';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { GameContext, MachineEvent } from '../interface/interface';
import {
  mockBalanceResponse,
  mockBetResponse,
  mockCancelResponse,
  mockContext,
  mockSettleResponse,
  mockSettleBetEvent,
  metadataStorageMock,
  mockSessionResponse,
  mockWageringUnauthorizedResponse,
} from '../utils/jest-mock.constants';
import { RpcException } from '@nestjs/microservices';
import {
  EMPTY_DESCRIPTION,
  FAILED_BALANCE_CASINO_CALL,
  FAILED_CANCEL_CASINO_CALL,
  FAILED_END_WAGER_CASINO_CALL,
  FAILED_WAGER_CASINO_CALL,
  NOT_FOUND,
} from '../exception/grpc-exception.constants';
import { MetadataStorage } from '../metadata-storage/metadata-storage.service';
import { TransactionalDataService } from '../state-machine/transactional-data.service';
import { CustomInvalidArgumentError } from '@flutter-global/fsp-core-common/dist/utils/errors/grpc-error';
import {
  BalanceResponse,
  BetResponse,
  CancelResponse,
  SettleResponse,
  WageringServiceClient,
} from '@flutter-global/fsp-platform-proto/dist/v1.0/wagering';
import { SessionManagerService } from 'src/session-manager/session-manager.service';
import { of, throwError } from 'rxjs';
import { MockCoreLogger } from 'src/utils/fsm-test-module';
import { EnvConfig } from 'src/configuration/configuration';
import { CriticalCasinoService } from './critical-casino.service';

jest.mock('@flutter-global/fsp-core-common', () => ({
  getServiceFromProto: jest.fn().mockReturnValue({
    balance: jest.fn(),
    bet: jest.fn(),
  }),
}));

describe('CasinoService', () => {
  let wageringServiceClient: WageringServiceClient;
  let sessionService: SessionManagerService;
  let casinoService: CasinoService;

  beforeEach(async () => {
    const mockEnvConfig: EnvConfig = {
      gameVersion: 'test-version',
      gcsEndpoint: '',
      sessionEndpoint: '',
      stateEndpoint: '',
      mathEndpoint: '',
      wageringEndpoint: '',
      env: '',
      serviceName: '',
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CasinoService,
        SessionManagerService,
        TransactionalDataService,
        CriticalCasinoService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn(() => mockEnvConfig),
          },
        },
        { provide: MetadataStorage, useValue: metadataStorageMock },
        { provide: 'CORE_LOGGER', useClass: MockCoreLogger },
      ],
    }).compile();

    casinoService = module.get<CasinoService>(CasinoService);
    sessionService = module.get<SessionManagerService>(SessionManagerService);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    wageringServiceClient = (casinoService as any).wageringServiceClient;
  });

  it('should be defined', () => {
    expect(casinoService).toBeDefined();
  });

  describe('balance', () => {
    it('should handle successful balance execution', async () => {
      jest.spyOn(wageringServiceClient, 'balance').mockReturnValue(of(mockBalanceResponse));

      const result = await casinoService.balance(mockContext as unknown as GameContext);

      expect(result).toEqual(mockBalanceResponse);
      expect(wageringServiceClient.balance).toHaveBeenCalled();
    });

    it('should handle errors from balance execution', async () => {
      const mockError = new Error(FAILED_BALANCE_CASINO_CALL);
      jest.spyOn(wageringServiceClient, 'balance').mockReturnValue(throwError(() => mockError));

      expect.assertions(1);
      try {
        await casinoService.balance(mockContext as unknown as GameContext);
        fail('did not throw');
      } catch (error) {
        expect((error as RpcException).message).toBe(FAILED_BALANCE_CASINO_CALL);
      }
    });

    it('should throw RpcException when balanceResponse.error is defined on balance method', async () => {
      const balanceErrorResponse = {
        error: {
          errorCode: 500,
          errorMessage: 'INTERNAL',
          description: 'Internal server error',
          errorPayload: {},
        },
      };

      jest.spyOn(wageringServiceClient, 'balance').mockReturnValue(of(balanceErrorResponse));

      await expect(casinoService.balance(mockContext as unknown as GameContext)).rejects.toThrow(
        new RpcException(balanceErrorResponse.error)
      );
    });

    it('should call balance two times in case of a 401 refresh / retry scenario', async () => {
      jest.spyOn(casinoService, 'retryOperation');

      const balanceMock = jest
        .spyOn(wageringServiceClient, 'balance')
        .mockReturnValueOnce(of(mockWageringUnauthorizedResponse as BalanceResponse))
        .mockReturnValueOnce(of(mockBalanceResponse as BalanceResponse));

      jest.spyOn(sessionService, 'refreshSession').mockResolvedValue(mockSessionResponse);

      try {
        await casinoService.balance(mockContext as unknown as GameContext);
        fail('did not throw');
      } catch (error) {
        expect(casinoService.retryOperation).toHaveBeenCalled();
        expect(balanceMock).toHaveBeenCalledTimes(2);
      }
    });
  });

  describe('wager', () => {
    it('should handle successful wager execution', async () => {
      jest.spyOn(wageringServiceClient, 'bet').mockReturnValue(of(mockBetResponse));

      const result = await casinoService.wager(mockContext as unknown as GameContext);

      expect(result).toEqual(mockBetResponse);
      expect(wageringServiceClient.bet).toHaveBeenCalled();
    });

    it('should handle errors from wager execution', async () => {
      const mockError = new Error(FAILED_WAGER_CASINO_CALL);
      jest.spyOn(wageringServiceClient, 'bet').mockReturnValue(throwError(() => mockError));

      expect.assertions(1);
      try {
        await casinoService.wager(mockContext as unknown as GameContext);
        fail('did not throw');
      } catch (error) {
        expect((error as RpcException).message).toBe(FAILED_WAGER_CASINO_CALL);
      }
    });

    it('should handle negative amount value error from wager execution', async () => {
      expect.assertions(1);
      const mockContextNegativeAmount = { ...mockContext, payload: { amount: -1 } };
      try {
        await casinoService.wager(mockContextNegativeAmount as unknown as GameContext);
        fail('did not throw');
      } catch (err: unknown) {
        const { error } = err as { error: { errorCode: number; description: string } };
        expect(error).toEqual(CustomInvalidArgumentError(EMPTY_DESCRIPTION));
      }
    });

    it('should throw RpcException when betResponse.error is defined on wager method', async () => {
      const betErrorResponse = {
        error: {
          errorCode: 500,
          errorMessage: 'INTERNAL',
          description: 'Internal server error',
          errorPayload: {},
        },
      };

      jest.spyOn(wageringServiceClient, 'bet').mockReturnValue(of(betErrorResponse));

      await expect(casinoService.wager(mockContext as unknown as GameContext)).rejects.toThrow(
        new RpcException(betErrorResponse.error)
      );
    });

    it('should call bet two times in case of a 401 refresh / retry scenario', async () => {
      jest.spyOn(casinoService, 'retryOperation');

      const betMock = jest
        .spyOn(wageringServiceClient, 'bet')
        .mockReturnValueOnce(of(mockWageringUnauthorizedResponse as BetResponse))
        .mockReturnValueOnce(of(mockBetResponse as BetResponse));

      jest.spyOn(sessionService, 'refreshSession').mockReturnValueOnce(Promise.resolve(mockSessionResponse));

      try {
        await casinoService.wager(mockContext as unknown as GameContext);
        fail('did not throw');
      } catch (error) {
        expect(casinoService.retryOperation).toHaveBeenCalled();
        expect(betMock).toHaveBeenCalledTimes(2);
      }
    });
  });

  describe('endWager', () => {
    it('should handle successful settle execution', async () => {
      jest.spyOn(wageringServiceClient, 'settle').mockReturnValue(of(mockSettleResponse));

      const result = await casinoService.endWager(
        mockContext as unknown as GameContext,
        mockSettleBetEvent as unknown as MachineEvent
      );

      expect(result).toEqual(mockSettleResponse);
      expect(wageringServiceClient.settle).toHaveBeenCalled();
    });

    it('should handle errors from settle execution', async () => {
      const mockError = new Error(FAILED_END_WAGER_CASINO_CALL);
      jest.spyOn(wageringServiceClient, 'settle').mockReturnValue(throwError(() => mockError));

      expect.assertions(1);
      try {
        await casinoService.endWager(
          mockContext as unknown as GameContext,
          mockSettleBetEvent as unknown as MachineEvent
        );
        fail('did not throw');
      } catch (error) {
        expect((error as RpcException).message).toBe(FAILED_END_WAGER_CASINO_CALL);
      }
    });

    it('should throw RpcException when settleResponse.error is defined on endWager method', async () => {
      const settleErrorResponse = {
        error: {
          code: 2,
          message: 'INTERNAL',
        },
      };

      mockSettleBetEvent.type = 'endGame';

      jest.spyOn(wageringServiceClient, 'settle').mockReturnValue(of(settleErrorResponse as unknown as SettleResponse));

      await expect(
        casinoService.endWager(mockContext as unknown as GameContext, mockSettleBetEvent as unknown as MachineEvent)
      ).rejects.toThrow(new RpcException(settleErrorResponse));
    });

    it('should handle errors from settle execution on endGame event type', async () => {
      const settleErrorResponse = {
        error: {
          code: 2,
          message: "Failed to call casino's 'endWager' method",
        },
      };
      jest.spyOn(wageringServiceClient, 'settle').mockReturnValue(of(settleErrorResponse as unknown as SettleResponse));

      await expect(
        casinoService.endWager(mockContext as unknown as GameContext, mockSettleBetEvent as unknown as MachineEvent)
      ).rejects.toThrow(new RpcException(settleErrorResponse));
    });

    it('should call settle two times in case of a 401 refresh / retry scenario', async () => {
      jest.spyOn(casinoService, 'retryOperation');

      const settleMock = jest
        .spyOn(wageringServiceClient, 'settle')
        .mockReturnValueOnce(of(mockWageringUnauthorizedResponse as SettleResponse))
        .mockReturnValueOnce(of(mockSettleResponse as SettleResponse));

      jest.spyOn(sessionService, 'refreshSession').mockReturnValueOnce(Promise.resolve(mockSessionResponse));
      try {
        await casinoService.endWager(mockContext as unknown as GameContext, {});
        fail('did not throw');
      } catch (error) {
        expect(casinoService.retryOperation).toHaveBeenCalled();
        expect(settleMock).toHaveBeenCalledTimes(2);
      }
    });

    it('should return an RpcException for retryOperation on session error', async () => {
      const sessionErrorResponse = {
        error: {
          errorCode: 404,
          errorMessage: 'NOT_FOUND',
          description: 'Session not found',
          errorPayload: {},
        },
      };
      jest.spyOn(casinoService, 'retryOperation');
      jest
        .spyOn(wageringServiceClient, 'settle')
        .mockReturnValueOnce(of(mockWageringUnauthorizedResponse as SettleResponse));
      jest.spyOn(sessionService, 'refreshSession').mockReturnValueOnce(Promise.resolve(sessionErrorResponse));

      try {
        await casinoService.endWager(mockContext as unknown as GameContext, {});
        fail('did not throw');
      } catch (error) {
        expect(casinoService.retryOperation).toHaveBeenCalled();
        expect(error).toEqual(new RpcException(sessionErrorResponse));
      }
    });

    it('should return an RpcException for retryOperation on no session found', async () => {
      jest.spyOn(casinoService, 'retryOperation');
      jest
        .spyOn(wageringServiceClient, 'settle')
        .mockReturnValueOnce(of(mockWageringUnauthorizedResponse as SettleResponse));
      jest.spyOn(sessionService, 'refreshSession').mockReturnValueOnce(Promise.resolve({ session: undefined }));

      try {
        await casinoService.endWager(mockContext as unknown as GameContext, {});
        fail('did not throw');
      } catch (error) {
        expect(casinoService.retryOperation).toHaveBeenCalled();
        expect(error).toEqual(new RpcException({ code: 404, message: NOT_FOUND }));
      }
    });
  });

  describe('cancel', () => {
    it('should handle successful cancel execution', async () => {
      jest.spyOn(wageringServiceClient, 'cancel').mockReturnValue(of(mockCancelResponse));

      const result = await casinoService.cancel(mockContext as unknown as GameContext);

      expect(result).toEqual(mockCancelResponse);
      expect(wageringServiceClient.cancel).toHaveBeenCalled();
    });

    it('should throw RpcException when cancelResponse.error is defined on cancel method', async () => {
      const cancelErrorResponse = {
        error: {
          errorCode: 500,
          errorMessage: 'INTERNAL',
          description: 'Internal server error',
          errorPayload: {},
        },
      };
      jest.spyOn(wageringServiceClient, 'cancel').mockReturnValue(of(cancelErrorResponse));

      await expect(casinoService.cancel(mockContext as unknown as GameContext)).rejects.toThrow(
        new RpcException(cancelErrorResponse.error)
      );
    });

    it('should handle errors from cancel execution', async () => {
      const mockError = new Error(FAILED_CANCEL_CASINO_CALL);
      jest.spyOn(wageringServiceClient, 'cancel').mockReturnValue(throwError(() => mockError));

      expect.assertions(1);
      try {
        await casinoService.cancel(mockContext as unknown as GameContext);
        fail('did not throw');
      } catch (error) {
        expect((error as RpcException).message).toBe(FAILED_CANCEL_CASINO_CALL);
      }
    });

    it('should call cancel two times in case of a 401 refresh / retry scenario', async () => {
      jest.spyOn(casinoService, 'retryOperation');

      const cancelMock = jest
        .spyOn(wageringServiceClient, 'cancel')
        .mockReturnValueOnce(of(mockWageringUnauthorizedResponse as CancelResponse))
        .mockReturnValueOnce(of(mockBalanceResponse as CancelResponse));

      jest.spyOn(sessionService, 'refreshSession').mockReturnValueOnce(Promise.resolve(mockSessionResponse));

      try {
        await casinoService.cancel(mockContext as unknown as GameContext);
        fail('did not throw');
      } catch (error) {
        expect(casinoService.retryOperation).toHaveBeenCalled();
        expect(cancelMock).toHaveBeenCalledTimes(2);
      }
    });
  });
});
