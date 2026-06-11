import { GameContext } from 'src/interface/interface';
import {
  mockContext,
  mockContextWithInvalidJackpotWin,
  mockContextWithJackpot,
  mockContextWithJackpotNoWin,
  mockContextWithJackpotWin,
  mockContextWithJackpotWinMidCycle,
  mockContextWithJackpotFinalNoSettle,
  mockContextWithJackpotAlreadySettled,
} from 'src/utils/jest-mock.constants';
import { CriticalCasinoService } from './critical-casino.service';
import { RpcException } from '@nestjs/microservices';
import { SubTransactionType } from '@flutter-global/fsp-platform-proto/dist/v1.0/wagering';

describe('CriticalCasinoService', () => {
  let criticalCasinoService: CriticalCasinoService;
  beforeEach(async () => {
    criticalCasinoService = new CriticalCasinoService();
    jest.clearAllMocks();
  });

  describe('prepareBalanceRequest', () => {
    it('should validate prepareBalanceRequest', () => {
      const result = criticalCasinoService.prepareBalanceRequest(mockContext as unknown as GameContext);
      expect(result.gameId).toBe(mockContext.round.gameId);
    });
  });

  describe('prepareBetRequest', () => {
    it('should validate prepareBetRequest without jackpot', () => {
      const result = criticalCasinoService.prepareBetRequest(mockContext as unknown as GameContext);

      expect(result.gameId).toBe(mockContext.round.gameId);
      expect(result.cycleId).toBe(mockContext.round.cycleId);
      expect(result.transactionId).toBe(mockContext.round.transactionalData?.transactionId);
      expect(result.amount).toBe(mockContext.payload.amount);
      expect(result.breakdown).toBeUndefined();
    });

    it('should validate prepareBetRequest with jackpot contribution breakdown', () => {
      const result = criticalCasinoService.prepareBetRequest(mockContextWithJackpot as unknown as GameContext);

      expect(result.gameId).toBe(mockContextWithJackpot.round.gameId);
      expect(result.cycleId).toBe(mockContextWithJackpot.round.cycleId);
      expect(result.amount).toBe(100);
      expect(result.breakdown).toBeDefined();
      expect(result.breakdown?.transactions).toHaveLength(3);
    });
  });

  describe('prepareSettleRequest', () => {
    it('should validate prepareSettleRequest without jackpot', () => {
      const result = criticalCasinoService.prepareSettleRequest(mockContext as unknown as GameContext);

      expect(result.gameId).toBe(mockContext.round.gameId);
      expect(result.cycleId).toBe(mockContext.round.cycleId);
      expect(result.transactionId).toBe(mockContext.round.transactionalData?.transactionId);
      expect(result.amount).toBe(mockContext.round.gameState.winAmount.toString());
      expect(result.cycleComplete).toBe(mockContext.round.transactionalData?.isFinalTransaction);
      expect(result.breakdown).toBeUndefined();
    });

    it('should validate prepareSettleRequest with jackpot config but no winners', () => {
      const result = criticalCasinoService.prepareSettleRequest(mockContextWithJackpotNoWin as unknown as GameContext);

      expect(result.breakdown).toBeDefined();
      expect(result.breakdown?.transactions).toHaveLength(1);

      const transactions = result.breakdown!.transactions!;
      expect(transactions[0]!.instanceId).toBe(`main:${mockContextWithJackpotNoWin.round.gameId}`);
      expect(transactions[0]!.type).toBe(SubTransactionType.TRANSACTION_TYPE_BASE_GAME);
      expect(transactions[0]!.amount).toBe(mockContext.round.gameState.winAmount.toString());
    });

    it('should validate prepareSettleRequest with jackpot winners', () => {
      const result = criticalCasinoService.prepareSettleRequest(mockContextWithJackpotWin as unknown as GameContext);
      expect(result.breakdown).toBeDefined();
      expect(result.breakdown?.transactions).toHaveLength(3);

      const transactions = result.breakdown!.transactions!;

      expect(transactions[0]!.instanceId).toBe(`main:${mockContextWithJackpotWin.round.gameId}`);
      expect(transactions[0]!.type).toBe(SubTransactionType.TRANSACTION_TYPE_BASE_GAME);
      expect(transactions[0]!.amount).toBe('100');

      expect(transactions[1]!.instanceId).toBe('jackpot:theme-1:pool-1');
      expect(transactions[1]!.type).toBe(SubTransactionType.TRANSACTION_TYPE_JACKPOT_WIN);
      expect(transactions[1]!.amount).toBe('500');
      expect(JSON.parse(transactions[1]!.info || '{}')).toEqual({ poolId: 'pool-1' });
    });

    it('should throw error when jackpot winner has no winAmount', () => {
      expect(() =>
        criticalCasinoService.prepareSettleRequest(mockContextWithInvalidJackpotWin as unknown as GameContext)
      ).toThrow(RpcException);
    });

    it('should include jackpot win in breakdown when jackpot won mid-cycle', () => {
      const result = criticalCasinoService.prepareSettleRequest(
        mockContextWithJackpotWinMidCycle as unknown as GameContext
      );

      expect(result.breakdown).toBeDefined();
      expect(result.breakdown?.transactions).toHaveLength(3);
      expect(result.breakdown?.transactions[1]!.type).toBe(SubTransactionType.TRANSACTION_TYPE_JACKPOT_WIN);
    });

    it('should NOT include jackpot win when cycle ends without jackpot win', () => {
      const result = criticalCasinoService.prepareSettleRequest(
        mockContextWithJackpotFinalNoSettle as unknown as GameContext
      );

      expect(result.breakdown).toBeDefined();
      expect(result.breakdown?.transactions).toHaveLength(1);
      expect(result.breakdown?.transactions[0]!.type).toBe(SubTransactionType.TRANSACTION_TYPE_BASE_GAME);
    });

    it('should only settle unsettled pools at final transaction (pool1 already settled, pool2 not yet)', () => {
      const result = criticalCasinoService.prepareSettleRequest(
        mockContextWithJackpotAlreadySettled as unknown as GameContext
      );

      expect(result.breakdown?.transactions).toHaveLength(2);
      expect(result.breakdown?.transactions[1]!.type).toBe(SubTransactionType.TRANSACTION_TYPE_JACKPOT_WIN);
      expect(JSON.parse(result.breakdown?.transactions[1]!.info || '{}')).toEqual({ poolId: 'pool-2' });
    });
  });
});
