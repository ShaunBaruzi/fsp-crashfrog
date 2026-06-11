import { GameContext, GameEvent, GameEventType, MachineEvent, WagerRequestDto } from '../interface/interface';
import {
  mockGameStateContext,
  mockJackpotStateData,
  mockMachineEvent,
  mockPlaceBetData,
} from '../utils/jest-mock.constants';
import { MachineContextService } from './machine-context.service';
import { Test, TestingModule } from '@nestjs/testing';
import { TransactionalDataService } from './transactional-data.service';
import { CycleState, WageringState } from '@flutter-global/fsp-platform-proto/dist/v1.0/game-state';
import { CANCEL_BET_SUCCESS } from 'src/exception/grpc-exception.constants';
import { BET_NOT_PROCESSED_ERROR } from 'src/utils/common.constants';
import { HttpStatus } from '@nestjs/common';
import { BehaviorSubject } from 'rxjs';
import { CriticalMachineContextService } from './critical-machine-context.service';
import { ConfigService } from '@nestjs/config';

describe('MachineContextService', () => {
  let service: MachineContextService;
  let criticalMachineContextService: CriticalMachineContextService;
  const mockConfigService = {
    get: jest.fn().mockReturnValue({ isJackpotGame: false, jackpotEngineEndpoint: '' }),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MachineContextService,
        TransactionalDataService,
        CriticalMachineContextService,
        {
          provide: ConfigService,
          useValue: mockConfigService,
        },
      ],
    }).compile();

    service = module.get<MachineContextService>(MachineContextService);
    criticalMachineContextService = module.get<CriticalMachineContextService>(CriticalMachineContextService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should update the open session event', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };

    service.updateOpenSessionEvent(context, mockMachineEvent as unknown as MachineEvent);

    expect(context.round.gameState.type).toBe(GameEventType.GAME_SESSION_OPEN_SESSION);
  });

  it('should update the player started event', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };

    service.updatePlayerStartedEvent(context, mockMachineEvent as unknown as MachineEvent);

    expect(context.round.gameState.type).toBe(GameEventType.PLAYER_STARTED);
  });

  it('should update the init math event', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };

    service.updateInitMathEvent(context, mockMachineEvent as unknown as MachineEvent);

    expect(context.round.gameState.type).toBe(GameEventType.MATH_INITIALISED);
  });

  it('should update the balance event', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };

    service.updateBalanceEvent(context, mockMachineEvent as unknown as MachineEvent);

    expect(context.round.gameState.type).toBe(GameEventType.CASINO_BALANCE_ACQUIRED);
  });

  it('should update the casino wager intent event', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };

    service.updateCasinoWagerIntentionEvent(context, mockMachineEvent as unknown as MachineEvent);

    expect(context.round.gameState.type).toBe(GameEventType.CASINO_WAGER_INTENTION);
  });

  it('should update the round pending on event', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };
    context.round.gameState.isPending = false;

    expect(context.round.gameState.isPending).toBe(false);

    service.setRoundPendingStateOn(context, mockMachineEvent as unknown as MachineEvent);

    expect(context.round.gameState.isPending).toBe(true);
  });

  it('should update the round voided event', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };

    service.setRoundVoided(context, mockMachineEvent as unknown as MachineEvent);

    expect(context.round.wageringState).toBe(WageringState.Voided);
  });

  it('should update the casino wager event', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };

    service.updateCasinoWagerEvent(context, mockMachineEvent as unknown as MachineEvent);

    expect(context.round.gameState.type).toBe(GameEventType.CASINO_WAGER_EXECUTED);
  });

  it('should update the place bet event', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };

    service.updatePlaceBetEvent(context, mockMachineEvent as unknown as MachineEvent);

    expect(context.round.gameState.type).toBe(GameEventType.MATH_BETTED);
  });

  it('should update the step event', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };

    service.updateStepEvent(context, mockMachineEvent as unknown as MachineEvent);

    expect(context.round.gameState.type).toBe(GameEventType.MATH_STEPPED);
  });

  it('should update the settle bet event', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };

    service.updateSettleBetEvent(context, mockMachineEvent as unknown as MachineEvent);

    expect(context.round.gameState.type).toBe(GameEventType.CLIENT_BALANCE_UPDATED);
  });

  it('should update the ready event', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };

    service.updateReadyEvent(context, mockMachineEvent as unknown as MachineEvent);

    expect(context.round.gameState.type).toBe(GameEventType.GAME_SESSION_READY_FOR_BET);
  });

  it('should update the cancel bet event', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
      payload: { amount: '100', gameId: '', cycleId: '', transactionId: '' },
    };

    service.updateCancelBetEvent(context, mockMachineEvent as unknown as MachineEvent);

    expect(context.round.gameState.type).toBe(GameEventType.CASINO_CANCELWAGER_EXECUTED);
  });

  it('should update the bet error event', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };

    service.updateBetErrorEvent(context, mockMachineEvent as unknown as MachineEvent);

    expect(context.round.gameState.type).toBe(GameEventType.MATH_BET_FAILED);
  });

  it('should update the bet error event on 4xx errors', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };

    const event = {
      type: 'error',
      data: {
        error: {
          errorCode: 400,
        },
      },
    };

    service.updateBetErrorEvent(context, event as unknown as MachineEvent);

    expect(context.round.gameState.type).toBe(GameEventType.MATH_BET_FAILED);
    expect(context.round.wageringState).toBe(WageringState.Voided);
    expect(context.round.cycleState).toBe(CycleState[CycleState.CycleOpen]);
  });

  it('should update the settle error event', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };

    service.updateSettleErrorEvent(context, mockMachineEvent as unknown as MachineEvent);

    expect(context.round.gameState.type).toBe(GameEventType.CASINO_ENDWAGER_FAILED);
  });

  it('should update the step error event', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };

    service.updateStepErrorEvent(context, mockMachineEvent as unknown as MachineEvent);

    expect(context.round.gameState.type).toBe(GameEventType.MATH_STEP_FAILED);
  });

  it('should update the round over event', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };

    service.updateRoundOverEvent(context, mockMachineEvent as unknown as MachineEvent);

    expect(context.round.gameState.type).toBe(GameEventType.GAME_SESSION_ROUND_OVER);
  });

  it('should update the round math event', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };

    jest.spyOn(criticalMachineContextService, 'updateJackpotMathResult');

    service.updateRoundMath(context, mockMachineEvent as unknown as MachineEvent);

    expect(context.round.gameDataToClient).toBeDefined();
    expect(context.round.gameState.mathState).toBeDefined();
    expect(context.round.transactionalData).toBeDefined();
    expect(context.round.gameState.cashOut).toBe(mockMachineEvent.data.cashOut);
    expect(criticalMachineContextService.updateJackpotMathResult).not.toHaveBeenCalled();
  });

  it('should update the round math event with jackpot result', () => {
    mockConfigService.get.mockReturnValueOnce({ isJackpotGame: true, jackpotEngineEndpoint: '' });

    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };

    jest.spyOn(criticalMachineContextService, 'updateJackpotMathResult');

    service.updateRoundMath(context, mockMachineEvent as unknown as MachineEvent);

    expect(criticalMachineContextService.updateJackpotMathResult).toHaveBeenCalled();
  });

  it('should update the round math event with cashOut false', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };

    const eventData = JSON.parse(JSON.stringify(mockMachineEvent));
    eventData.data.cashOut = null as unknown as boolean;

    service.updateRoundMath(context, eventData as unknown as MachineEvent);

    expect(context.round.gameDataToClient).toBeDefined();
    expect(context.round.gameState.mathState).toBeDefined();
    expect(context.round.transactionalData).toBeDefined();
    expect(context.round.gameState.cashOut).toBe(eventData.data?.cashOut);
    expect(context.round.gameState.cashOut).toBe(null);
  });

  it('should update the step draw response event', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };

    service.updateRoundMath(context, mockMachineEvent as unknown as MachineEvent);

    expect(context.round.gameState.cashOut).toBe(mockMachineEvent.data?.cashOut);
    expect(context.round.gameDataToClient).toBe(mockMachineEvent.data.gameData);
    expect(context.round.gameState.mathState).toBe(mockMachineEvent.data.mathState);
  });

  it('should update the step draw response event with cashout false and no win', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };

    const eventData = JSON.parse(JSON.stringify(mockMachineEvent));
    eventData.data.cashOut = null as unknown as boolean;
    eventData.data.win = 0;

    service.updateRoundMath(context, eventData as unknown as MachineEvent);

    expect(context.round.gameState.cashOut).toBe(eventData.data?.cashOut);
    expect(context.round.gameState.cashOut).toBe(null);
    expect(context.round.gameDataToClient).toBe(eventData.data.gameData);
    expect(context.round.gameState.mathState).toBe(eventData.data.mathState);
  });

  it('should update the round credits event', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };

    service.updateRoundCredits(context, mockMachineEvent as unknown as MachineEvent);

    expect(context.round.gameState.credits).toBe(mockMachineEvent.data.balance.balance.toString());
    expect(context.round.transactionalData).toBeDefined();
  });

  it('should update the place bet intent', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
      payload: mockPlaceBetData.betData,
    };

    jest.spyOn(service, 'updateCasinoWagerIntentionEvent');
    jest.spyOn(service, 'updateWageringState');
    jest.spyOn(service, 'updateCycleState');

    service.updatePlaceBetIntent(context, mockMachineEvent as unknown as MachineEvent);

    expect(service.updateCasinoWagerIntentionEvent).toHaveBeenCalled();
    expect(service.updateWageringState).toHaveBeenCalled();
    expect(service.updateCycleState).toHaveBeenCalled();
    expect(context.round.gameState.betAmount).toBe((context.payload as WagerRequestDto)?.amount);
  });

  it('should update the place bet intent with no amount', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
      payload: { ...mockPlaceBetData.betData, amount: '' },
    };

    jest.spyOn(service, 'updateCasinoWagerIntentionEvent');
    jest.spyOn(service, 'updateWageringState');
    jest.spyOn(service, 'updateCycleState');

    service.updatePlaceBetIntent(context, mockMachineEvent as unknown as MachineEvent);

    expect(service.updateCasinoWagerIntentionEvent).toHaveBeenCalled();
    expect(service.updateWageringState).toHaveBeenCalled();
    expect(service.updateCycleState).toHaveBeenCalled();
    expect(context.round.gameState.betAmount).toBe((context.payload as WagerRequestDto)?.amount);
    expect(context.round.gameState.betAmount).toBe('');
  });

  it('should update the place bet response event', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
      payload: { amount: '100', gameId: '', cycleId: '', transactionId: '' },
    };

    jest.spyOn(service, 'updateCasinoWagerEvent');
    jest.spyOn(service, 'updateWageringState');
    jest.spyOn(service, 'updateCycleState');

    service.updatePlaceBetResponse(context, mockMachineEvent as unknown as MachineEvent);

    expect(context.round.gameDataToClient).toBeDefined();
    expect(context.round.gameState.credits).toBe(mockMachineEvent?.data.balance?.balance);
    expect(service.updateCasinoWagerEvent).toHaveBeenCalled();
    expect(service.updateWageringState).toHaveBeenCalled();
    expect(service.updateCycleState).toHaveBeenCalled();
  });

  it('should update the cancel bet intent', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
      payload: mockPlaceBetData.betData,
    };

    jest.spyOn(service, 'updateCancelBetIntentionEvent');
    jest.spyOn(service, 'updateWageringState');
    jest.spyOn(service, 'updateCycleState');

    service.updateCancelBetIntent(context, mockMachineEvent as unknown as MachineEvent);

    expect(service.updateCancelBetIntentionEvent).toHaveBeenCalled();
    expect(service.updateWageringState).toHaveBeenCalled();
    expect(service.updateCycleState).toHaveBeenCalled();
  });

  it('should update the cancel bet response', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
      payload: mockPlaceBetData.betData,
    };

    jest.spyOn(service, 'updateCancelBetEvent');
    jest.spyOn(service, 'updateWageringState');
    jest.spyOn(service, 'updateCycleState');

    service.updateCancelBetResponse(context, mockMachineEvent as unknown as MachineEvent);

    expect(service.updateCancelBetEvent).toHaveBeenCalled();
    expect(service.updateWageringState).toHaveBeenCalled();
    expect(service.updateCycleState).toHaveBeenCalled();
    expect(context.error).toEqual({
      name: 'CancelBetSuccess',
      message: CANCEL_BET_SUCCESS,
      errorMessage: BET_NOT_PROCESSED_ERROR,
      errorCode: HttpStatus.UNPROCESSABLE_ENTITY,
    });
  });

  it('should call updateBetErrorEvent on voidCycleOnBetError event', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };

    jest.spyOn(service, 'updateBetErrorEvent');

    service.voidCycleOnBetError(context, mockMachineEvent as unknown as MachineEvent);

    expect(service.updateBetErrorEvent).toHaveBeenCalled();
  });

  it('should update the end game data', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };

    service.updateEndGameData(context, mockMachineEvent as unknown as MachineEvent);

    expect(context.round.gameDataToClient).toBe(mockMachineEvent.data.gameData);
    expect(context.round.gameState.mathState).toBe(mockMachineEvent.data.mathState);
    expect(context.round.gameState.winAmount).toBe(mockMachineEvent.data.win.toString());
  });

  it('should return true if the event is a cashOut', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };

    const result = service.isCashout(context, mockMachineEvent as unknown as GameEvent);

    expect(result).toBe(true);
  });

  it('should return true if the event is a server error', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };

    const result = service.isServerError(context, mockMachineEvent as unknown as GameEvent);

    expect(result).toBe(false);
  });

  it('should set win to 10 after an endGame event', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };

    const event = {
      ...mockMachineEvent,
      type: 'endGame',
      data: { ...mockMachineEvent.data, win: 10 },
    };

    const result = service.isEndGameWithUnsettledBet(context, event as unknown as MachineEvent);

    expect(result).toBe(true);
  });

  it('should skip setting win on endGame event (on win 0)', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };

    const event = {
      ...mockMachineEvent,
      type: 'endGame',
      data: { ...mockMachineEvent.data, win: 0 },
    };

    const result = service.isEndGameWithUnsettledBet(context, event as unknown as MachineEvent);

    expect(result).toBe(false);
  });

  it('should return false from isCashoutWithBet event', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };
    context.round.gameState.isPending = false;

    const result = service.isCashoutWithBet(context, mockMachineEvent as unknown as GameEvent);
    expect(result).toBe(context.round.gameState.isPending && mockMachineEvent.data.cashOut);
    expect(result).toBe(false);
  });
  it('should return true from isCashoutWithBet event', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };
    context.round.gameState.isPending = true;

    const result = service.isCashoutWithBet(context, mockMachineEvent as unknown as GameEvent);
    expect(result).toBe(context.round.gameState.isPending && mockMachineEvent.data.cashOut);
    expect(result).toBe(true);
  });

  it('should return true from isCashoutNoBet event', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };
    context.round.gameState.isPending = false;

    const result = service.isCashoutNoBet(context, mockMachineEvent as unknown as GameEvent);
    expect(result).toBe(!context.round.gameState.isPending && mockMachineEvent.data.cashOut);
    expect(result).toBe(true);
  });

  it('should return false from isCashoutNoBet event', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };
    context.round.gameState.isPending = true;

    const result = service.isCashoutNoBet(context, mockMachineEvent as unknown as GameEvent);
    expect(result).toBe(!context.round.gameState.isPending && mockMachineEvent.data.cashOut);
    expect(result).toBe(false);
  });

  it('should isServerError return true if the error is 500', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };
    const eventData = JSON.parse(JSON.stringify(mockMachineEvent)) as unknown as GameEvent;
    eventData.data.error = {
      name: 'Internal server error',
      errorCode: 500,
      message: 'Service unavailable',
    };

    const result = service.isServerError(context, eventData);

    expect(result).toBe(true);
  });

  it('should isServerError return false if the error is different than 500', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };

    const eventData = JSON.parse(JSON.stringify(mockMachineEvent)) as unknown as GameEvent;
    eventData.data.error = {
      name: 'Bad Request',
      errorCode: 400,
      message: 'Client specified an invalid argument.',
    };

    const result = service.isServerError(context, eventData);

    expect(result).toBe(false);
  });

  it('should isServerError return false if no error is provided', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };

    const eventData = JSON.parse(JSON.stringify(mockMachineEvent)) as unknown as GameEvent;
    const result = service.isServerError(context, eventData);

    expect(result).toBe(false);
    expect(eventData.data.error).toBe(undefined);
  });

  it('should update the jackpot contribution intent event', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };

    service.updateJackpotContributionIntentEvent(context, mockMachineEvent as unknown as MachineEvent);

    expect(context.round.gameState.type).toBe(GameEventType.JACKPOT_CONTRIBUTION_INTENTION);
  });

  it('should update the jackpot contribution confirmation event', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: mockGameStateContext,
    };

    service.updateJackpotContributionEvent(context, mockMachineEvent as unknown as MachineEvent);

    expect(context.round.gameState.type).toBe(GameEventType.JACKPOT_CONTRIBUTED);
  });

  it('should return isJackpotGame config', () => {
    const result = service.isJackpotGame;

    expect(result).toBe(mockConfigService.get().isJackpotGame);
  });

  it('should update jackpot settled pools', () => {
    const stored = new BehaviorSubject<boolean>(false);

    const context: GameContext = {
      stored,
      round: structuredClone(mockGameStateContext),
    };

    context.round.jackpotStateData = structuredClone(mockJackpotStateData);

    service.updateJackpotSettledPools(context, mockMachineEvent as unknown as MachineEvent);

    expect(context.round.jackpotStateData.winResult.filter(winR => winR.isSettled).map(winR => winR.poolId)).toEqual(
      context.round.jackpotStateData.winResult.map(winResult => winResult.poolId)
    );
  });
});
