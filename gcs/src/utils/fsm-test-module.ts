import { Test, TestingModule } from '@nestjs/testing';
import { CasinoService } from '../casino/casino.service';
import { GameMathService } from '../math-engine/game-math.service';
import { StateManagerService } from '../state-manager/state-manager.service';
import { StateMachineService } from '../state-machine/state-machine.service';
import { MathService } from '../math-engine/math.service';
import { RoundService } from '../round/round.service';
import { MACHINE_FACTORY } from './common.constants';
import { gameMachineFactory } from './helper-functions';
import {
  mockBalance,
  mockEndGameResponse,
  mockSession,
  mockSessionRequest,
  mockStepDrawDataResponse,
  mockWager,
  mockGameSessionStateSnapshot,
  MockClsService,
  mockRecordBetSuccessResponse,
} from './jest-mock.constants';
import { of } from 'rxjs';
import { GameEngineController } from '../game-engine/game-engine.controller';
import { GameEngineService } from '../game-engine/game-engine.service';
import { ConfigModule } from '@nestjs/config';
import configuration from '../configuration/configuration';
import { MetadataInterceptor } from '../interceptor/metadata.interceptor';
import { MetadataOptions } from '@grpc/grpc-js';
import { MetadataStorage } from '../metadata-storage/metadata-storage.service';
import { MachineContextService } from '../state-machine/machine-context.service';
import { TransactionalDataService } from '../state-machine/transactional-data.service';
import { ClsService } from 'nestjs-cls';
import { CriticalCasinoService } from 'src/casino/critical-casino.service';
import { CriticalMachineContextService } from 'src/state-machine/critical-machine-context.service';
import { JackpotEngineService } from '../jackpot-engine/jackpot-engine.service';

class MathServiceMock {
  getStartupData = jest.fn().mockResolvedValue({ mathState: '{}', gameData: '{}' });

  bet = jest.fn().mockResolvedValue({ mathState: '{}', gameData: '{}', cashOut: true, win: 300 });

  step = jest.fn().mockResolvedValue({ gameData: '{}', mathState: '{}', cashOut: true, win: 300 });

  endGame = jest.fn().mockResolvedValue({ mathState: '{}', gameData: '{}', win: 300 });
}

export class MockGrpcMathService {
  getStartupData = jest.fn().mockResolvedValue({ mathState: '{}', gameData: '{}' });

  bet = jest.fn().mockResolvedValue({ mathState: '{}', gameData: '{}', cashOut: true, win: 300 });

  step = jest.fn().mockResolvedValue({ gameData: '{}', mathState: '{}', cashOut: true, win: 300 });

  endGame = jest.fn().mockResolvedValue({ mathState: '{}', gameData: '{}', win: 300 });

  healthCheck = jest.fn().mockResolvedValue({ healthy: true, message: 'MathEngine is up and running.' });
}

class MockStateManagerService {
  createRound = jest.fn().mockImplementation(() => false);

  findLastRoundBySessionId = jest.fn().mockResolvedValue({ session: mockSession, round: mockGameSessionStateSnapshot });

  healthCheck = jest.fn().mockResolvedValue({ cassandra: { healthy: true }, kafka: { healthy: true } });
}

class CasinoServiceMock {
  balance = jest.fn().mockResolvedValue(mockBalance);

  wager = jest.fn().mockResolvedValue(mockWager);

  endWager = jest.fn().mockResolvedValue(mockBalance);
}

const responseObservable = of({ round: mockGameSessionStateSnapshot });
class RoundServiceMock {
  createSession = jest.fn().mockResolvedValue(mockSessionRequest);

  startRound = jest.fn().mockResolvedValue(Promise.resolve(responseObservable));

  placeBet = jest.fn().mockResolvedValue(Promise.resolve(responseObservable));

  placeBetObservable = jest.fn().mockImplementation(() => {
    return of(responseObservable);
  });

  stepDraw = jest.fn().mockResolvedValue(
    of({
      gameData: '{}',
      mathState: '{}',
      win: 300,
      cashOut: true,
    })
  );

  stepDrawObservable = jest.fn().mockImplementation(() => {
    return of(mockStepDrawDataResponse);
  });

  endGame = jest.fn().mockResolvedValue(of(mockEndGameResponse));

  endGameObservable = jest.fn().mockImplementation(() => {
    return of(mockEndGameResponse);
  });
}

export class PlaceHolderInterceptor {}

export class MockMetadataStorage {
  public _metadataProperties!: MetadataOptions;

  set operatorContext(value: MetadataOptions) {
    this._metadataProperties = value;
  }

  get operatorContext(): MetadataOptions {
    return this._metadataProperties;
  }
}

export class MockCoreLogger {
  public trace(message?: unknown, ...optionalParams: unknown[]): void {
    console.log('Mock trace:', message, ...optionalParams);
  }

  public debug(message?: unknown, ...optionalParams: unknown[]): void {
    console.log('Mock debug:', message, ...optionalParams);
  }

  public info(message?: unknown, ...optionalParams: unknown[]): void {
    console.log('Mock info:', message, ...optionalParams);
  }

  public warn(message?: unknown, ...optionalParams: unknown[]): void {
    console.warn('Mock warn:', message, ...optionalParams);
  }

  public error(message?: unknown, ...optionalParams: unknown[]): void {
    console.error('Mock error:', message, ...optionalParams);
  }

  public fatal(message?: unknown, ...optionalParams: unknown[]): void {
    console.error('Mock fatal:', message, ...optionalParams);
  }
}

class MockJackpotEngineService {
  recordBet = jest.fn().mockResolvedValue(mockRecordBetSuccessResponse);
}

export const TestModule = async (): Promise<TestingModule> => {
  process.env['IS_JACKPOT_GAME'] = 'false';
  StateMachineService.prototype.stepDraw = jest.fn().mockResolvedValue(of({ gameData: 'gameData' }));
  const clsService = new MockClsService();
  const moduleRef = await Test.createTestingModule({
    imports: [ConfigModule.forRoot({ isGlobal: true, load: [configuration] })],
    controllers: [GameEngineController],
    providers: [
      {
        provide: ClsService,
        useValue: clsService,
      },
      GameEngineService,
      StateMachineService,
      GameMathService,
      StateManagerService,
      MathService,
      MachineContextService,
      TransactionalDataService,
      MetadataStorage,
      CriticalCasinoService,
      CriticalMachineContextService,
      { provide: MetadataStorage, useClass: MockMetadataStorage },
      { provide: MathService, useClass: MathServiceMock },
      { provide: CasinoService, useClass: CasinoServiceMock },
      { provide: RoundService, useClass: RoundServiceMock },
      { provide: GameMathService, useClass: MockGrpcMathService },
      { provide: StateManagerService, useClass: MockStateManagerService },
      { provide: JackpotEngineService, useClass: MockJackpotEngineService },
      {
        provide: MACHINE_FACTORY,
        useFactory: gameMachineFactory,
        inject: [StateMachineService, MachineContextService],
      },
      {
        provide: 'CORE_LOGGER',
        useClass: MockCoreLogger,
      },
    ],
  })
    .overrideInterceptor(MetadataInterceptor)
    .useClass(PlaceHolderInterceptor)
    .compile();

  return moduleRef;
};
