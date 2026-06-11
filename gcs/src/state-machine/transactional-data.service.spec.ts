import { TransactionalDataService } from './transactional-data.service';
import {
  GameContext,
  GameStateContext,
  GcsErrorResponse,
  MachineEvent,
  TransactionDescription,
} from '../interface/interface';
import { TransactionType, TransactionalData } from '@flutter-global/fsp-platform-proto/dist/v1.0/game-state';
import { mockGameStateContext, mockMachineEvent, mockStartUpDataRequest } from '../utils/jest-mock.constants';
import { BehaviorSubject } from 'rxjs';

describe('TransactionalDataService', () => {
  let transactionalDataService: TransactionalDataService;
  let context: GameContext;

  beforeEach(async () => {
    transactionalDataService = new TransactionalDataService();

    const payload = mockStartUpDataRequest;
    const round = { ...mockGameStateContext, transactionalData: [] } as unknown as GameStateContext;
    const stored = new BehaviorSubject<boolean>(false);

    context = {
      round,
      payload: { ...payload, amount: '100' },
      stored,
    };
  });

  const assertTransactionalData = (
    expectedType: TransactionType,
    expectedDescription: TransactionDescription,
    expectedAmount?: string | number,
    expectedFinalTransaction?: boolean
  ): void => {
    const transactionalData = context.round.transactionalData as TransactionalData;

    expect(transactionalData.transactionType).toBe(expectedType);
    expect(transactionalData.transactionDescription).toBe(expectedDescription);
    expect(transactionalData.amount).toBe(expectedAmount);
    if (expectedFinalTransaction !== undefined) {
      expect(transactionalData.isFinalTransaction).toBe(expectedFinalTransaction);
    }
  };

  describe('updateBetIntentTransactionalData', () => {
    it('should update transactional data with the provided amount', () => {
      const event: MachineEvent = mockMachineEvent as unknown as MachineEvent;

      transactionalDataService.updateBetIntentTransactionalData(context, event);

      assertTransactionalData(TransactionType.Bet, TransactionDescription.BET_PROPOSED, '100');
    });
  });

  describe('updateBetTransactionalData', () => {
    it('should update transactional data with an amount', () => {
      transactionalDataService.updateBetTransactionalData(context, {});

      assertTransactionalData(TransactionType.Bet, TransactionDescription.BET_PLACED, '100');
    });
  });

  describe('updateSettleIntentTransactionalData', () => {
    it('should update transactional data with the provided win amount and set isFinalTransaction to true', () => {
      const event: MachineEvent = { ...mockMachineEvent, data: { win: '100' } } as unknown as MachineEvent;

      transactionalDataService.updateSettleIntentTransactionalData(context, event);

      assertTransactionalData(TransactionType.Settle, TransactionDescription.SETTLEMENT_DETERMINED, '100', false);
    });
  });

  describe('updateSettleResponseTransactionalData', () => {
    it('should update transactional data with an amount and set isFinalTransaction to true', () => {
      transactionalDataService.updateSettleResponseTransactionalData(context, {});

      assertTransactionalData(TransactionType.Settle, TransactionDescription.SETTLEMENT_FULFILLED, 25, false);
    });
  });

  describe('updateCancelBetIntentTransactionalData', () => {
    it('should update cancel intent transactional data', () => {
      transactionalDataService.updateCancelBetIntentTransactionalData(context, {});

      assertTransactionalData(TransactionType.Cancel, TransactionDescription.CANCEL_INITIATED, '100');
    });
  });

  describe('updateCancelResponseTransactionalData', () => {
    it('should update transactional data with an amount and set isFinalTransaction to false', () => {
      transactionalDataService.updateCancelResponseTransactionalData(context, {});

      assertTransactionalData(TransactionType.Cancel, TransactionDescription.CANCEL_COMPLETED, 25, true);
    });
  });

  describe('updateFailedBetTransactionalData', () => {
    it('should update transactional data with an amount and set isFinalTransaction to false', () => {
      transactionalDataService.updateFailedBetTransactionalData(context, {
        data: { error: undefined },
      } as unknown as MachineEvent);

      assertTransactionalData(TransactionType.Bet, TransactionDescription.BET_FAILED, '100', false);
    });

    it('should call betErrorCodeToDescription and update transactional data with the correct description and amount', () => {
      const mockErrorResponse = {
        error: { errorCode: 451, description: 'Internal server error', errorMessage: 'INTERNAL' },
      } as GcsErrorResponse;

      const mockTransactionDescription = TransactionDescription.BET_FAILED_REGULATORY;
      jest.spyOn(transactionalDataService, 'betErrorCodeToDescription').mockReturnValue(mockTransactionDescription);

      transactionalDataService.updateFailedBetTransactionalData(context, {
        data: mockErrorResponse,
      } as unknown as MachineEvent);

      expect(transactionalDataService.betErrorCodeToDescription).toHaveBeenCalledWith(
        mockErrorResponse.error?.errorCode
      );

      assertTransactionalData(TransactionType.Bet, mockTransactionDescription, '100', false);
    });
  });

  describe('TransactionalDataService - betErrorCodeToDescription', () => {
    it('should return BET_FAILED_INVALID_INPUT for error code 400', () => {
      const result = transactionalDataService.betErrorCodeToDescription(400);
      expect(result).toBe(TransactionDescription.BET_FAILED_INVALID_INPUT);
    });

    it('should return BET_FAILED_UNAUTHORIZED for error code 401', () => {
      const result = transactionalDataService.betErrorCodeToDescription(401);
      expect(result).toBe(TransactionDescription.BET_FAILED_UNAUTHORIZED);
    });

    it('should return BET_FAILED_FUNDS for error code 402', () => {
      const result = transactionalDataService.betErrorCodeToDescription(402);
      expect(result).toBe(TransactionDescription.BET_FAILED_FUNDS);
    });

    it('should return BET_FAILED_TRANSFER for error code 422', () => {
      const result = transactionalDataService.betErrorCodeToDescription(422);
      expect(result).toBe(TransactionDescription.BET_FAILED_TRANSFER);
    });

    it('should return BET_FAILED_REGULATORY for error code 451', () => {
      const result = transactionalDataService.betErrorCodeToDescription(451);
      expect(result).toBe(TransactionDescription.BET_FAILED_REGULATORY);
    });

    it('should return BET_FAILED for an unknown error code', () => {
      const result = transactionalDataService.betErrorCodeToDescription(999);
      expect(result).toBe(TransactionDescription.BET_FAILED);
    });
  });
});
