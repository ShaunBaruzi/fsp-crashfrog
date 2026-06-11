import { Test, TestingModule } from '@nestjs/testing';
import { of } from 'rxjs';
import { GameMathService } from './game-math.service';
import { ServiceResponse } from '../interface/interface';
import { Metadata } from '@grpc/grpc-js';
import { ConfigModule } from '@nestjs/config';
import configuration from '../configuration/configuration';
import {
  ExecuteBetMathRequest,
  ExecuteBetMathResponse,
  ExecuteEndGameMathRequest,
  ExecuteEndGameMathResponse,
  ExecuteStepMathRequest,
  ExecuteStepMathResponse,
  MathEngineClient,
} from '@flutter-global/fsp-platform-proto/dist/v1.0/math-engine';
import { mockEndGameResponse, mockStartUpDataRequest } from '../utils/jest-mock.constants';
import { stringifyObject } from '../utils/helper-functions';

jest.mock('@flutter-global/fsp-core-common', () => ({
  getServiceFromProto: jest.fn().mockReturnValue({
    getStartupData: jest.fn(),
    executeBetMath: jest.fn(),
    executeStepMath: jest.fn(),
    executeEndGameMath: jest.fn(),
  }),
}));

describe('GameMathService', () => {
  let service: GameMathService;
  let mathEngineClient: MathEngineClient;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, load: [configuration] })],
      providers: [GameMathService, { provide: 'MATH_PACKAGE', useValue: mathEngineClient }],
    }).compile();

    service = module.get<GameMathService>(GameMathService);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mathEngineClient = (service as any).gameMathService;
  });

  it('service should be defined', () => {
    expect(service).toBeDefined();
  });

  it('mathEngineClient should be defined', () => {
    expect(mathEngineClient).toBeDefined();
  });

  describe('getStartupData', () => {
    it('should call grpcMathService.getStartupData', async () => {
      const mockResponse: ServiceResponse = {
        mathState: '{ number: 5 }',
        gameData: JSON.stringify({ initialNumber: 5 }),
        win: 50,
        cashOut: true,
      };
      jest.spyOn(mathEngineClient, 'getStartupData').mockReturnValue(of(mockResponse));

      const response = await service.getStartupData(mockStartUpDataRequest, new Metadata());

      expect(response).toEqual(mockResponse);
    });
  });

  describe('bet', () => {
    it('should call grpcMathService.ExecuteBetMath', async () => {
      const betMathRequest: ExecuteBetMathRequest = {
        gameData: stringifyObject({ isHighGuess: true, number: 2 }),
        mathState: '{}',
        bet: 30,
        buyIn: false,
      };
      const betMathResponse: ExecuteBetMathResponse = {
        gameData: stringifyObject({ newNumber: 2 }),
        mathState: '{}',
        cashOut: true,
        win: 300,
      };
      jest.spyOn(mathEngineClient, 'executeBetMath').mockReturnValue(of(betMathResponse));

      const response = await service.bet(betMathRequest, new Metadata());

      expect(response).toEqual(betMathResponse);
    });
  });

  describe('step', () => {
    it('should call grpcMathService.ExecuteStepMath', async () => {
      const stepMathRequest: ExecuteStepMathRequest = {
        gameData: stringifyObject({ win: true, cashOut: true }),
        mathState: stringifyObject({}),
      };
      const stepMathResponse: ExecuteStepMathResponse = {
        gameData: '{}',
        mathState: '{}',
        win: 300,
        cashOut: true,
      };
      jest.spyOn(mathEngineClient, 'executeStepMath').mockReturnValue(of(stepMathResponse));

      const response = await service.step(stepMathRequest, new Metadata());

      expect(response).toEqual(stepMathResponse);
    });
  });

  describe('endGame', () => {
    it('should call grpcMathService.EndGame', async () => {
      const endGameRequest: ExecuteEndGameMathRequest = { mathState: '{}' };
      const endGameResponse: ExecuteEndGameMathResponse = mockEndGameResponse;
      const metadata = new Metadata();
      const sessionId = 'd86666d1552f7f369e5b145fdf9d84947797d334';
      metadata.add('operatorContext', sessionId);

      jest.spyOn(mathEngineClient, 'executeEndGameMath').mockReturnValue(of(endGameResponse));

      const result = await service.endGame(endGameRequest, metadata);

      expect(result).toEqual(endGameResponse);
    });
  });
});
