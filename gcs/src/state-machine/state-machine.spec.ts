import { MachineEvent } from '../interface/interface';
import { StateMachine } from './state-machine';
import { StateMachineService } from './state-machine.service';
import { MathService } from '../math-engine/math.service';
import { TestModule } from '../utils/fsm-test-module';
import { metadataStorageMock, mockGameStateContext } from '../utils/jest-mock.constants';
import { MachineContextService } from './machine-context.service';
import { stringifyObject } from '../utils/helper-functions';
import { RpcException } from '@nestjs/microservices';
import { FAILED_BALANCE_CASINO_CALL, FAILED_BET_MATH_CALL } from 'src/exception/grpc-exception.constants';
import {
  ExecuteStepMathResponse,
  ExecuteStepMathRequest,
  ExecuteBetMathResponse,
} from '@flutter-global/fsp-platform-proto/dist/v1.0/math-engine';
import { MetadataStorage } from 'src/metadata-storage/metadata-storage.service';

describe('StateMachine', () => {
  let mockStateMachineService: StateMachineService;
  let mockMathService: MathService;
  let mockMachineContextService: MachineContextService;

  let stateMachine: StateMachine;
  let mockLoggerLog: jest.SpyInstance;
  let mockLoggerError: jest.SpyInstance;
  let balanceServiceSpy: jest.SpyInstance;
  let initMathServiceSpy: jest.SpyInstance;
  let stepServiceSpy: jest.SpyInstance;

  let visitedStates = [] as MachineEvent[];

  beforeEach(async () => {
    const moduleRef = await TestModule();

    const metadataStorage = moduleRef.get<MetadataStorage>(MetadataStorage);
    metadataStorage.metadataProperties = metadataStorageMock.metadataProperties;
    mockStateMachineService = moduleRef.get<StateMachineService>(StateMachineService);
    mockMathService = moduleRef.get<MathService>(MathService);
    mockMachineContextService = moduleRef.get<MachineContextService>(MachineContextService);

    stateMachine = new StateMachine(mockStateMachineService, mockMachineContextService, mockGameStateContext, {
      amount: 50,
    });

    stateMachine.machineHandle.onTransition(state => {
      visitedStates.push(state.value as MachineEvent);
    });

    mockLoggerLog = jest.spyOn(stateMachine.logger, 'info');
    mockLoggerError = jest.spyOn(stateMachine.logger, 'error');
    balanceServiceSpy = jest.spyOn(mockStateMachineService, 'balance');
    initMathServiceSpy = jest.spyOn(mockStateMachineService, 'initMath');
    stepServiceSpy = jest.spyOn(mockStateMachineService, 'stepDraw');
  });

  afterEach(() => {
    jest.clearAllMocks();
    mockLoggerLog.mockRestore();
    mockLoggerError.mockRestore();
    balanceServiceSpy.mockRestore();
    initMathServiceSpy.mockRestore();
    stepServiceSpy.mockRestore();
    visitedStates = [];

    jest.restoreAllMocks();
  });

  it('should create an instance of StateMachine', () => {
    expect(stateMachine).toBeDefined();
    expect(stateMachine instanceof StateMachine).toBeTruthy();
  });

  it('should handle the START event', async () => {
    const event = { type: 'START' } as MachineEvent;
    stateMachine.sendEvent(event);
    await new Promise(process.nextTick);

    expect(visitedStates).toStrictEqual(['initial', 'initMath', 'balance', 'ready']);
  });

  it('should transition to the balance state and execute actions', async () => {
    stateMachine.machineHandle.stop().start();
    stateMachine.machineHandle.send({ type: 'START' });
    expect(stateMachine.machineHandle.getSnapshot().value).toBe('initMath');
    mockLoggerLog.mockRestore();
    balanceServiceSpy.mockRestore();
    initMathServiceSpy.mockRestore();
  });

  it('should handle the stepDraw event correctly', async () => {
    // Move machine to "ready" state
    stateMachine.sendEvent({ type: 'START' } as MachineEvent);
    await new Promise(process.nextTick);

    // Send the STEP event
    stateMachine.sendEvent({ type: 'STEP' } as MachineEvent);
    await new Promise(process.nextTick);

    // Machine should've transitioned to "stepDraw" state
    expect(visitedStates).toStrictEqual(['ready', 'balance', 'ready', 'stepDraw', 'settleBet', 'roundOver']);
  });

  it('should reach and handle the roundOver event correctly', async () => {
    // Mock the stepDraw method to return a cashOut response of true in order to reach the roundOver state
    jest.spyOn(mockMathService, 'step').mockImplementation(async (_stepMathRequest: ExecuteStepMathRequest) => {
      return {
        gameData: stringifyObject({ cashOut: true }),
        mathState: '{}',
        win: 300,
        cashOut: true,
      } as ExecuteStepMathResponse;
    });

    stateMachine.sendEvent({ type: 'START' } as MachineEvent);
    await new Promise(process.nextTick);
    stateMachine.sendEvent({ type: 'STEP' } as MachineEvent);
    await new Promise(process.nextTick);

    // Machine should've transitioned to "roundOver" state
    expect(visitedStates).toStrictEqual([
      'roundOver',
      'initMath',
      'balance',
      'ready',
      'stepDraw',
      'settleBet',
      'roundOver',
    ]);
  });

  it('should reach and handle the startError event correctly upon initMath step fail', async () => {
    jest.spyOn(mockStateMachineService, 'initMath').mockImplementation(async () => {
      throw new Error('Mock error during initMath');
    });

    mockGameStateContext.gameState.fsmState = 0;

    stateMachine = new StateMachine(mockStateMachineService, mockMachineContextService, mockGameStateContext, {
      amount: 50,
    });

    visitedStates = [];

    stateMachine.machineHandle.onTransition(state => {
      visitedStates.push(state.value as MachineEvent);
    });

    stateMachine.sendEvent({ type: 'START' } as MachineEvent);
    await new Promise(process.nextTick);

    expect(visitedStates).toStrictEqual(['initial', 'initMath', 'startError']);
  });

  it('should reach and handle the startError event correctly upon balance step fail', async () => {
    jest.spyOn(mockStateMachineService, 'balance').mockImplementation(async () => {
      throw new Error('Mock error during balance');
    });

    mockGameStateContext.gameState.fsmState = 0;

    stateMachine = new StateMachine(mockStateMachineService, mockMachineContextService, mockGameStateContext, {
      amount: 50,
    });

    visitedStates = [];

    stateMachine.machineHandle.onTransition(state => {
      visitedStates.push(state.value as MachineEvent);
    });

    stateMachine.sendEvent({ type: 'START' } as MachineEvent);
    await new Promise(process.nextTick);

    // machine should've transitioned correctly to "startError" state
    expect(visitedStates).toEqual(['initial', 'initMath', 'balance', 'startError']);
  });

  it('should reach and handle the betError event correctly upon placeBet step fail', async () => {
    jest.spyOn(mockStateMachineService, 'placeBet').mockImplementation(async () => {
      throw new Error('Mock error during placeBet');
    });

    mockGameStateContext.gameState.fsmState = 0;

    stateMachine = new StateMachine(mockStateMachineService, mockMachineContextService, mockGameStateContext, {
      amount: 50,
    });

    visitedStates = [];

    stateMachine.machineHandle.onTransition(state => {
      visitedStates.push(state.value as MachineEvent);
    });

    stateMachine.sendEvent({ type: 'START' } as MachineEvent);
    await new Promise(process.nextTick);
    stateMachine.sendEvent({ type: 'BET' } as MachineEvent);
    await new Promise(process.nextTick);

    // Machine should've transitioned correctly to "betError" state
    expect(visitedStates).toStrictEqual(['initial', 'initMath', 'balance', 'ready', 'placeBet', 'betError']);
  });

  it('should reach and handle the cancelBet event correctly upon placeBet step fail with server error type', async () => {
    visitedStates = [];
    jest.spyOn(mockStateMachineService, 'placeBet').mockImplementation(async () => {
      // trigger a server error
      throw new RpcException({ description: FAILED_BALANCE_CASINO_CALL, errorCode: 500 });
    });

    jest.spyOn(mockStateMachineService, 'cancelBet').mockImplementation(async () => ({
      balance: { balance: '100' },
    }));

    mockGameStateContext.gameState.fsmState = 0;

    stateMachine = new StateMachine(mockStateMachineService, mockMachineContextService, mockGameStateContext, {
      amount: 50,
    });

    visitedStates = [];

    stateMachine.machineHandle.onTransition(state => {
      visitedStates.push(state.value as MachineEvent);
    });

    stateMachine.sendEvent({ type: 'START' } as MachineEvent);
    await new Promise(process.nextTick);
    stateMachine.sendEvent({ type: 'BET' } as MachineEvent);
    await new Promise(process.nextTick);

    // machine should've transitioned correctly to "cancelBet" state
    expect(visitedStates).toEqual(['initial', 'initMath', 'balance', 'ready', 'placeBet', 'cancelBet', 'betError']);
  });

  it('should reach and handle the cancelBet event correctly upon placeBet and cancelBet api calls failing', async () => {
    visitedStates = [];
    jest.spyOn(mockStateMachineService, 'placeBet').mockImplementation(async () => {
      // trigger a server error
      throw new RpcException({ description: FAILED_BALANCE_CASINO_CALL, errorCode: 500 });
    });

    mockGameStateContext.gameState.fsmState = 0;

    stateMachine = new StateMachine(mockStateMachineService, mockMachineContextService, mockGameStateContext, {
      amount: 50,
    });

    visitedStates = [];

    stateMachine.machineHandle.onTransition(state => {
      visitedStates.push(state.value as MachineEvent);
    });

    stateMachine.sendEvent({ type: 'START' } as MachineEvent);
    await new Promise(process.nextTick);
    stateMachine.sendEvent({ type: 'BET' } as MachineEvent);
    await new Promise(process.nextTick);

    // machine should've transitioned correctly to "cancelBet" state
    expect(visitedStates).toEqual([
      'initial',
      'initMath',
      'balance',
      'ready',
      'placeBet',
      'cancelBet',
      'cancelBetError',
    ]);
  });

  it('should reach and handle the stepError state correctly upon stepDraw failing', async () => {
    visitedStates = [];
    jest.spyOn(mockStateMachineService, 'stepDraw').mockImplementation(async () => {
      // trigger a server error
      throw new RpcException({ description: 'Test Error', errorCode: 500 });
    });

    mockGameStateContext.gameState.fsmState = 0;

    stateMachine = new StateMachine(mockStateMachineService, mockMachineContextService, mockGameStateContext, {
      amount: 50,
    });

    visitedStates = [];

    stateMachine.machineHandle.onTransition(state => {
      visitedStates.push(state.value as MachineEvent);
    });

    stateMachine.sendEvent({ type: 'START' } as MachineEvent);
    await new Promise(process.nextTick);
    stateMachine.sendEvent({ type: 'STEP' } as MachineEvent);
    await new Promise(process.nextTick);

    expect(visitedStates).toEqual(['initial', 'initMath', 'balance', 'ready', 'stepDraw', 'stepError']);
  });

  it('should reach and handle the endGameError state correctly upon endGame failing', async () => {
    visitedStates = [];
    jest.spyOn(mockStateMachineService, 'endGame').mockImplementation(async () => {
      // trigger a server error
      throw new RpcException({ description: 'Test Error', errorCode: 500 });
    });

    mockGameStateContext.gameState.fsmState = 0;

    stateMachine = new StateMachine(mockStateMachineService, mockMachineContextService, mockGameStateContext, {
      amount: 50,
    });

    visitedStates = [];

    stateMachine.machineHandle.onTransition(state => {
      visitedStates.push(state.value as MachineEvent);
    });

    stateMachine.sendEvent({ type: 'START' } as MachineEvent);
    await new Promise(process.nextTick);
    stateMachine.sendEvent({ type: 'END' } as MachineEvent);
    await new Promise(process.nextTick);

    expect(visitedStates).toEqual(['initial', 'initMath', 'balance', 'ready', 'endGame', 'endGameError']);
  });

  it('should handle the stepError state correctly upon triggering START action', async () => {
    visitedStates = [];
    jest.spyOn(mockStateMachineService, 'stepDraw').mockImplementation(async () => {
      // trigger a server error
      throw new RpcException({ description: 'Test Error', errorCode: 500 });
    });

    mockGameStateContext.gameState.fsmState = 0;

    stateMachine = new StateMachine(mockStateMachineService, mockMachineContextService, mockGameStateContext, {
      amount: 50,
    });

    visitedStates = [];

    stateMachine.machineHandle.onTransition(state => {
      visitedStates.push(state.value as MachineEvent);
    });

    stateMachine.sendEvent({ type: 'START' } as MachineEvent);
    await new Promise(process.nextTick);
    stateMachine.sendEvent({ type: 'STEP' } as MachineEvent);
    await new Promise(process.nextTick);
    stateMachine.sendEvent({ type: 'START' } as MachineEvent);
    await new Promise(process.nextTick);

    expect(visitedStates).toEqual([
      'initial',
      'initMath',
      'balance',
      'ready',
      'stepDraw',
      'stepError',
      'balance',
      'ready',
    ]);
  });

  it('should handle the stepError state correctly upon triggering STEP action', async () => {
    visitedStates = [];
    jest.spyOn(mockStateMachineService, 'stepDraw').mockImplementation(async () => {
      // trigger a server error
      throw new RpcException({ description: 'Test Error', errorCode: 500 });
    });

    mockGameStateContext.gameState.fsmState = 0;

    stateMachine = new StateMachine(mockStateMachineService, mockMachineContextService, mockGameStateContext, {
      amount: 50,
    });

    visitedStates = [];

    stateMachine.machineHandle.onTransition(state => {
      visitedStates.push(state.value as MachineEvent);
    });

    stateMachine.sendEvent({ type: 'START' } as MachineEvent);
    await new Promise(process.nextTick);
    stateMachine.sendEvent({ type: 'STEP' } as MachineEvent);
    await new Promise(process.nextTick);
    stateMachine.sendEvent({ type: 'STEP' } as MachineEvent);
    await new Promise(process.nextTick);

    expect(visitedStates).toEqual([
      'initial',
      'initMath',
      'balance',
      'ready',
      'stepDraw',
      'stepError',
      'stepDraw',
      'stepError',
    ]);
  });

  it('should handle the cancelBetError state correctly upon triggering RETRY action', async () => {
    visitedStates = [];
    jest.spyOn(mockStateMachineService, 'betDraw').mockImplementation(async () => {
      throw new RpcException({ description: FAILED_BET_MATH_CALL, errorCode: 500 });
    });

    mockGameStateContext.gameState.fsmState = 0;

    stateMachine = new StateMachine(mockStateMachineService, mockMachineContextService, mockGameStateContext, {
      amount: 50,
    });

    visitedStates = [];

    stateMachine.machineHandle.onTransition(state => {
      visitedStates.push(state.value as MachineEvent);
    });

    stateMachine.sendEvent({ type: 'START' } as MachineEvent);
    await new Promise(process.nextTick);
    stateMachine.sendEvent({ type: 'BET' } as MachineEvent);
    await new Promise(process.nextTick);
    stateMachine.sendEvent({ type: 'RETRY' } as MachineEvent);
    await new Promise(process.nextTick);

    expect(visitedStates).toEqual([
      'initial',
      'initMath',
      'balance',
      'ready',
      'placeBet',
      'betDraw',
      'cancelBet',
      'cancelBetError',
      'cancelBet',
      'cancelBetError',
    ]);
  });

  it('should handle the settleError state correctly upon triggering RETRY action', async () => {
    visitedStates = [];
    jest.spyOn(mockStateMachineService, 'placeBet').mockImplementation(async () => ({ balance: { balance: '5' } }));
    jest.spyOn(mockStateMachineService, 'betDraw').mockImplementation(
      async () =>
        ({
          win: 0,
          cashOut: true,
          gameData: '{}',
          mathState: '{}',
        }) as ExecuteBetMathResponse
    );
    jest.spyOn(mockStateMachineService, 'settleBet').mockImplementation(async () => {
      throw new RpcException({ description: 'Test Error', errorCode: 500 });
    });

    mockGameStateContext.gameState.fsmState = 0;

    stateMachine = new StateMachine(mockStateMachineService, mockMachineContextService, mockGameStateContext, {
      amount: 50,
    });

    visitedStates = [];

    stateMachine.machineHandle.onTransition(state => {
      visitedStates.push(state.value as MachineEvent);
    });

    stateMachine.sendEvent({ type: 'START' } as MachineEvent);
    await new Promise(process.nextTick);
    stateMachine.sendEvent({ type: 'BET' } as MachineEvent);
    await new Promise(process.nextTick);
    stateMachine.sendEvent({ type: 'RETRY' } as MachineEvent);
    await new Promise(process.nextTick);

    expect(visitedStates).toEqual([
      'initial',
      'initMath',
      'balance',
      'ready',
      'placeBet',
      'betDraw',
      'settleBet',
      'settleError',
      'settleBet',
      'settleError',
    ]);
  });

  describe('isJackpotGame enabled', () => {
    beforeEach(() => {
      jest.spyOn(mockMachineContextService, 'isJackpotGame', 'get').mockReturnValue(true);
    });

    it('should handle the START event and contribute to jackpot', async () => {
      visitedStates = [];
      jest.spyOn(mockStateMachineService, 'betDraw').mockImplementation(
        async () =>
          ({
            win: 0,
            cashOut: true,
            gameData: '{}',
            mathState: '{}',
            jackpotResult: { shouldSettleJackpot: true, wonPoolIds: ['pool1'] },
          }) as ExecuteBetMathResponse
      );

      jest.spyOn(mockStateMachineService, 'settleBet').mockImplementation(async () => {
        throw new RpcException({ description: 'Test Error', errorCode: 500 });
      });

      mockGameStateContext.gameState.fsmState = 0;

      stateMachine = new StateMachine(mockStateMachineService, mockMachineContextService, mockGameStateContext, {
        amount: 50,
      });

      stateMachine.machineHandle.onTransition(state => {
        visitedStates.push(state.value as MachineEvent);
      });

      stateMachine.sendEvent({ type: 'START' });
      await new Promise(process.nextTick);
      stateMachine.sendEvent({ type: 'BET' });
      await new Promise(process.nextTick);

      expect(visitedStates).toEqual([
        'initial',
        'initMath',
        'balance',
        'ready',
        'placeBet',
        'betDraw',
        'recordJackpotBet',
        'settleBet',
        'settleError',
      ]);
    });

    it('should handle the START event and cancel bet', async () => {
      visitedStates = [];
      jest.spyOn(mockStateMachineService, 'betDraw').mockImplementation(
        async () =>
          ({
            win: 0,
            cashOut: true,
            gameData: '{}',
            mathState: '{}',
            jackpotResult: { shouldSettleJackpot: true, wonPoolIds: ['pool1'] },
          }) as ExecuteBetMathResponse
      );

      jest.spyOn(mockStateMachineService, 'recordJackpotBet').mockImplementation(async () => {
        throw new RpcException({ description: 'Test Error', errorCode: 500 });
      });

      mockGameStateContext.gameState.fsmState = 0;
      stateMachine = new StateMachine(mockStateMachineService, mockMachineContextService, mockGameStateContext, {
        amount: 10,
      });

      stateMachine.machineHandle.onTransition(state => {
        visitedStates.push(state.value as MachineEvent);
      });

      stateMachine.sendEvent({ type: 'START' });
      await new Promise(process.nextTick);
      stateMachine.sendEvent({ type: 'BET' });
      await new Promise(process.nextTick);

      expect(visitedStates).toEqual([
        'initial',
        'initMath',
        'balance',
        'ready',
        'placeBet',
        'betDraw',
        'recordJackpotBet',
        'cancelBet',
        'cancelBetError',
      ]);
    });
  });
});
