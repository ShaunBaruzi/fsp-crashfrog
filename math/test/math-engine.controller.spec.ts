import { Test } from '@nestjs/testing';
import { MathEngineController } from '../src/math-engine/math-engine.controller';
import { RngService } from '../src/rng/rng.service';
import { mockBetMathRequest, mockEndGameRequest, mockRngService, MockMetadataStorage } from './utils/spec.mock';
import { MathEngineService } from '../src/math-engine/math-engine.service';
import { HealthService } from '../src/health/health.service';
import { MetadataStorage } from '../src/metadata-storage/metadata-storage.service';
import { HealthCheckResponse_ServingStatus } from '@flutter-global/fsp-platform-proto/dist/v1.0/health';
import { lastValueFrom } from 'rxjs';

describe('MathEngineController', () => {
  let mathEngineController: MathEngineController;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [MathEngineController],
      providers: [
        { provide: RngService, useValue: mockRngService },
        MathEngineService,
        HealthService,
        { provide: MetadataStorage, useValue: MockMetadataStorage },
      ],
    }).compile();

    mathEngineController = moduleRef.get<MathEngineController>(MathEngineController);
  });

  it("should invoke the rng microservice 'get' method and return a random number between 1 and 10", async () => {
    const result = await mathEngineController.getStartupData({ mathState: '{}', gameData: '{}', configuration: {} });

    const gameDataResponse = JSON.parse(result.gameData);

    expect(result).toBeDefined();
    expect(result.gameData).toBeDefined();
    expect(result.mathState).toBeDefined();
    expect(gameDataResponse.initialNumber).toBeDefined();
    expect(gameDataResponse.initialNumber).toBeLessThanOrEqual(10);
    expect(gameDataResponse.initialNumber).toBeGreaterThanOrEqual(1);
  });

  it("should get the data and invoke the 'mathEngineService.executeBetMath' method", async () => {
    const result = await mathEngineController.executeBetMath(mockBetMathRequest);

    const gameDataResponse = JSON.parse(result.gameData);

    expect(result).toBeDefined();
    expect(result).toHaveProperty('gameData');
    expect(result).toHaveProperty('cashOut');
    expect(result).toHaveProperty('win');
    expect(gameDataResponse).toHaveProperty('newNumber');
  });

  it("should get the data and invoke the 'mathEngineService.endGame' method", async () => {
    const result = await mathEngineController.endGame(mockEndGameRequest);

    expect(result).toBeDefined();
    expect(result).toHaveProperty('gameData');
    expect(result).toHaveProperty('mathState');
    expect(result).toHaveProperty('win');
  });

  it('should throw an error when the request is invalid', async () => {
    try {
      await mathEngineController.getStartupData({ mathState: '{', gameData: '{', configuration: {} });
    } catch (error) {
      expect(error).toBeDefined();
      expect(error).toBeInstanceOf(Error);
      expect((error as { message: string }).message).toBe(
        "Expected property name or '}' in JSON at position 1 (line 1 column 2)"
      );
    }
  });

  it('should throw an error when the service class throws an error', async () => {
    try {
      await mathEngineController.getStartupData({
        mathState: '{number: 0}',
        gameData: '{number: 0}',
        configuration: {},
      });
    } catch (error) {
      expect(error).toBeDefined();
      expect(error).toBeInstanceOf(Error);
      expect((error as { message: string }).message).toBe(
        "Expected property name or '}' in JSON at position 1 (line 1 column 2)"
      );
    }
  });

  it('should return the health check status message', async () => {
    const result = await mathEngineController.healthCheck();
    expect(result).toEqual({ status: HealthCheckResponse_ServingStatus.SERVING });
  });

  it('should return the health watch status message', async () => {
    const observable = await mathEngineController.healthWatch();
    const result = await lastValueFrom(observable);

    expect(result).toEqual({ status: HealthCheckResponse_ServingStatus.SERVING });
  });
});
