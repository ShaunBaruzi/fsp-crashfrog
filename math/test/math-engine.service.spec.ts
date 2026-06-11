import { Test } from '@nestjs/testing';
import { RngService } from '../src/rng/rng.service';
import { MathEngineService } from '../src/math-engine/math-engine.service';
import { mockRngService } from './utils/spec.mock';

describe('MathEngineService', () => {
  let mathEngineService: MathEngineService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [MathEngineService, { provide: RngService, useValue: mockRngService }],
    }).compile();

    mathEngineService = moduleRef.get<MathEngineService>(MathEngineService);
  });

  it("should invoke rng microservice 'get' method and return a random number between 1 and 10", async () => {
    const result = await mathEngineService.getStartupData({ mathState: '{}', gameData: '{}', configuration: {} });

    const gameDataResponse = JSON.parse(result.gameData);

    expect(result).toBeDefined();
    expect(result).toHaveProperty('mathState');
    expect(result).toHaveProperty('gameData');
    expect(gameDataResponse.initialNumber).toBeDefined();
    expect(gameDataResponse.initialNumber).toBeGreaterThanOrEqual(1);
    expect(gameDataResponse.initialNumber).toBeLessThanOrEqual(10);
  });

  it('should return a bet response', async () => {
    const mockBetRequest = { isHighGuess: true, number: 5, betAmount: 10 };

    const result = await mathEngineService.executeBetMath(mockBetRequest);

    expect(result).toBeDefined();
    expect(result).toHaveProperty('mathState');
    expect(result).toHaveProperty('gameData');
    expect(result).toHaveProperty('cashOut');
    expect(result).toHaveProperty('win');
  });

  it('should return a step response', async () => {
    const mockStepRequest = { gameData: JSON.stringify({ win: true, cashOut: true }), mathState: '{}' };

    const result = await mathEngineService.executeStepMath(mockStepRequest);

    expect(result).toBeDefined();
    expect(result).toHaveProperty('mathState');
    expect(result).toHaveProperty('gameData');
    expect(result).toHaveProperty('cashOut');
    expect(result).toHaveProperty('win');
  });

  it('should return an endGame response', async () => {
    const mockEndGameRequest = { mathState: '{}' };

    const result = await mathEngineService.endGame(mockEndGameRequest);

    expect(result).toBeDefined();
    expect(result).toHaveProperty('gameData');
    expect(result).toHaveProperty('mathState');
    expect(result).toHaveProperty('win');
    expect(typeof result.gameData).toBe('string');
    expect(typeof result.mathState).toBe('string');
    expect(typeof result.win).toBe('number');
  });
});
