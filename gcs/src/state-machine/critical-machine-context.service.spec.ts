import {
  mockContext,
  mockMachineEvent,
  mockContextWithJackpotNoWin,
  mockContextWithJackpotWin,
} from 'src/utils/jest-mock.constants';
import { CriticalMachineContextService } from './critical-machine-context.service';
import { TestingModule, Test } from '@nestjs/testing';
import { GameContext, MachineEvent, ServiceResponse, WageringState } from 'src/interface/interface';
import { RecordBetResponse } from '@flutter-global/fsp-core-common/dist/interfaces/proto/v1.0/jackpot-engine';
import { ExecuteBetMathResponse } from '@flutter-global/fsp-platform-proto/dist/v1.0/math-engine';
import { ConfigService } from '@nestjs/config';

describe('CriticalMachineContextService', () => {
  let service: CriticalMachineContextService;
  const mockConfigService = {
    get: jest.fn().mockReturnValue({ isJackpotGame: true, jackpotWinPlaceholder: 'JKP_WIN_PLACEHOLDER' }),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [CriticalMachineContextService, { provide: ConfigService, useValue: mockConfigService }],
    }).compile();

    service = module.get<CriticalMachineContextService>(CriticalMachineContextService);
  });

  it('should update gameState credits with the wagering balance from the event data', () => {
    const newBalanceValue = '9400';

    service.updateCredits(
      mockContext as unknown as GameContext,
      { balance: { balance: newBalanceValue } } as unknown as ServiceResponse
    );

    expect(mockContext.round.gameState.credits).toBe(newBalanceValue);
  });

  it('should update the gameState betAmount with the amount sent from the client, bound to the context payload', () => {
    service.updateBetAmount(mockContext as unknown as GameContext);

    expect(mockContext.round.gameState.betAmount).toBe(mockContext.payload.amount);
  });

  it('should update the gameState win with the amount sent by the math engine', () => {
    const newWinValue = 1;

    service.updateRoundWins(mockContext as unknown as GameContext, { data: { win: newWinValue } } as MachineEvent);

    expect(mockContext.round.gameState.winAmount).toBe(newWinValue.toString());
  });

  it('should determine that the cycle has unsettled bet based on the closing wagering state, win & "endGame" event type', () => {
    const result = service.cycleHasUnsettledBet(mockMachineEvent, WageringState.Closing);

    expect(result).toBe(true);
  });

  it('should return false if wagering state is not closing', () => {
    mockMachineEvent.type = 'BET';

    const result = service.cycleHasUnsettledBet(mockMachineEvent, WageringState.Open);

    expect(result).toBe(false);
  });

  it('should return false if there are no wins on the eventData object', () => {
    // @ts-expect-error because the win amount should be a string
    mockMachineEvent.data.win = undefined;
    const result = service.cycleHasUnsettledBet(mockMachineEvent, WageringState.Closing);

    expect(result).toBe(false);
  });

  describe('updateJackpotMathResult', () => {
    it('should update shouldSettleJackpot and add winning pool ids to winResult', () => {
      const context = structuredClone(mockContextWithJackpotNoWin) as unknown as GameContext;

      const wonPoolIds = ['pool-1', 'pool-2'];
      const event: MachineEvent = {
        data: {
          jackpotResult: {
            shouldSettleJackpot: true,
            wonPoolIds,
          },
        } as unknown as ServiceResponse,
      };

      service.updateJackpotMathResult(context, event);

      expect(context.round.jackpotStateData!.shouldSettleJackpot).toBe(
        (event.data as ExecuteBetMathResponse).jackpotResult!.shouldSettleJackpot
      );
      expect(context.round.jackpotStateData!.winResult).toEqual(
        wonPoolIds.map(poolId => ({ poolId, isWinner: true, isSettled: false }))
      );
    });

    it('should not add duplicate pool ids to winResult', () => {
      const context = structuredClone(mockContextWithJackpotWin) as unknown as GameContext;

      const existingPoolId = mockContextWithJackpotWin.round.jackpotStateData.winResult[0]!.poolId;
      const newPoolId = 'newPoolId';
      const wonPoolIds = [existingPoolId, newPoolId];
      const event: MachineEvent = {
        data: {
          jackpotResult: {
            shouldSettleJackpot: true,
            wonPoolIds,
          },
        } as unknown as ServiceResponse,
      };

      service.updateJackpotMathResult(context, event);

      const poolIds = context.round.jackpotStateData!.winResult.map(w => w.poolId);
      expect(poolIds.filter(id => id === existingPoolId)).toHaveLength(1);
      expect(poolIds).toContain(newPoolId);
    });

    it('should not modify context when jackpotResult is undefined', () => {
      const context = structuredClone(mockContextWithJackpotNoWin) as unknown as GameContext;
      const originalJackpotState = structuredClone(context.round.jackpotStateData);

      const event: MachineEvent = {
        data: {} as ServiceResponse,
      };

      service.updateJackpotMathResult(context, event);

      expect(context.round.jackpotStateData).toEqual(originalJackpotState);
    });

    it('should handle empty wonPoolIds array', () => {
      const context = structuredClone(mockContextWithJackpotNoWin) as unknown as GameContext;

      const event: MachineEvent = {
        data: {
          jackpotResult: {
            shouldSettleJackpot: false,
            wonPoolIds: [],
          },
        } as unknown as ServiceResponse,
      };

      service.updateJackpotMathResult(context, event);

      expect(context.round.jackpotStateData!.shouldSettleJackpot).toBe(false);
      expect(context.round.jackpotStateData!.winResult).toEqual([]);
    });
  });

  describe('updateJackpotWinAmount', () => {
    const poolName1 = 'pool-1';
    const poolName2 = 'pool-2';
    const wonPoolsAmount = {
      [poolName1]: 300,
      [poolName2]: 500,
    };
    const initialWinAmount = 200;

    it('should update winResult with win amounts and add to total winAmount when shouldSettleJackpot is true', () => {
      const context = structuredClone(mockContextWithJackpotWin) as unknown as GameContext;
      context.round.gameState.winAmount = initialWinAmount.toString();

      const event: MachineEvent = {
        data: {
          success: {
            betId: 'betId',
            status: 0,
            result: [
              { poolId: poolName1, winAmount: wonPoolsAmount[poolName1].toString(), currency: 'USD' },
              { poolId: poolName2, winAmount: wonPoolsAmount[poolName2].toString(), currency: 'USD' },
            ],
            createdAt: 'date',
          },
        } as RecordBetResponse,
      };

      service.updateJackpotWinAmount(context, event);

      expect(context.round.jackpotStateData!.winResult.find(w => w.poolId === poolName1)!.winAmount).toBe(
        wonPoolsAmount[poolName1].toString()
      );
      expect(context.round.jackpotStateData!.winResult.find(w => w.poolId === poolName2)!.winAmount).toBe(
        wonPoolsAmount[poolName2].toString()
      );
      expect(context.round.gameState.winAmount).toBe(
        (initialWinAmount + wonPoolsAmount[poolName1] + wonPoolsAmount[poolName2]).toString()
      );
    });

    it('should create winResult entry when poolId does not exist in current winResult not add jackpot wins to total', () => {
      const context = structuredClone(mockContextWithJackpotNoWin) as unknown as GameContext;
      context.round.jackpotStateData!.shouldSettleJackpot = false;
      context.round.gameState.winAmount = initialWinAmount.toString();

      const event: MachineEvent = {
        data: {
          success: {
            betId: 'betId',
            status: 0,
            result: [{ poolId: poolName1, winAmount: wonPoolsAmount[poolName1].toString(), currency: 'USD' }],
            createdAt: 'date',
          },
        } as RecordBetResponse,
      };

      service.updateJackpotWinAmount(context, event);

      expect(context.round.jackpotStateData!.winResult.find(w => w.poolId === poolName1)!.winAmount).toBe(
        wonPoolsAmount[poolName1].toString()
      );
      expect(context.round.jackpotStateData!.winResult.find(w => w.poolId === poolName1)!.isSettled).toBe(false);
      expect(context.round.gameState.winAmount).toBe(initialWinAmount.toString());
    });

    it('should handle empty result array without modifying winAmount', () => {
      const context = structuredClone(mockContextWithJackpotWin) as unknown as GameContext;
      context.round.jackpotStateData!.shouldSettleJackpot = true;
      context.round.gameState.winAmount = initialWinAmount.toString();

      const event: MachineEvent = {
        data: {
          success: {
            betId: 'betId',
            status: 0,
            result: [],
            createdAt: 'date',
          },
        } as RecordBetResponse,
      };

      service.updateJackpotWinAmount(context, event);

      expect(context.round.gameState.winAmount).toBe(initialWinAmount.toString());
    });
  });

  describe('updateJackpotWinPlaceholder', () => {
    const PLACEHOLDER = 'JKP_WIN_PLACEHOLDER';

    beforeEach(() => {
      mockConfigService.get.mockReturnValue({ isJackpotGame: true, jackpotWinPlaceholder: PLACEHOLDER });
    });

    it('should replace placeholder in gameDataToClient and mathState with totalWinAmount', () => {
      const context = structuredClone(mockContextWithJackpotWin) as unknown as GameContext;
      context.round.gameDataToClient = `{"win":"${PLACEHOLDER}"}`;
      context.round.gameState.mathState = `{"jkpWin":"${PLACEHOLDER}"}`;
      context.round.jackpotStateData!.totalWinAmount = '1500';

      service.updateJackpotWinPlaceholder(context, {} as MachineEvent);

      expect(context.round.gameDataToClient).toBe('{"win":"1500"}');
      expect(context.round.gameState.mathState).toBe('{"jkpWin":"1500"}');
    });

    it('should replace all occurrences of placeholder when it appears multiple times', () => {
      const context = structuredClone(mockContextWithJackpotWin) as unknown as GameContext;
      context.round.gameDataToClient = `{"win":"${PLACEHOLDER}","total":"${PLACEHOLDER}"}`;
      context.round.gameState.mathState = `{"a":"${PLACEHOLDER}","b":"${PLACEHOLDER}"}`;
      context.round.jackpotStateData!.totalWinAmount = '300';

      service.updateJackpotWinPlaceholder(context, {} as MachineEvent);

      expect(context.round.gameDataToClient).toBe('{"win":"300","total":"300"}');
      expect(context.round.gameState.mathState).toBe('{"a":"300","b":"300"}');
    });

    it('should replace placeholder with 0 when jackpotStateData is undefined', () => {
      const context = structuredClone(mockContextWithJackpotNoWin) as unknown as GameContext;
      context.round.gameDataToClient = `{"win":"${PLACEHOLDER}"}`;
      context.round.gameState.mathState = `{"jkpWin":"${PLACEHOLDER}"}`;
      context.round.jackpotStateData = undefined;

      service.updateJackpotWinPlaceholder(context, {} as MachineEvent);

      expect(context.round.gameDataToClient).toBe('{"win":"0"}');
      expect(context.round.gameState.mathState).toBe('{"jkpWin":"0"}');
    });

    it('should not modify strings that do not contain the placeholder', () => {
      const context = structuredClone(mockContextWithJackpotWin) as unknown as GameContext;
      context.round.gameDataToClient = '{"win":"0"}';
      context.round.gameState.mathState = '{"jkpWin":"0"}';
      context.round.jackpotStateData!.totalWinAmount = '500';

      service.updateJackpotWinPlaceholder(context, {} as MachineEvent);

      expect(context.round.gameDataToClient).toBe('{"win":"0"}');
      expect(context.round.gameState.mathState).toBe('{"jkpWin":"0"}');
    });
  });
});
