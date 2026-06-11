import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { AppModule } from '../src/app.module';
import { RngService } from '../src/rng/rng.service';
import { mockRngService, MockMetadataStorage } from './utils/spec.mock';
import { MathEngineService } from '../src/math-engine/math-engine.service';
import { MathEngineController } from '../src/math-engine/math-engine.controller';
import { ExecuteBetMathRequest } from '@flutter-global/fsp-platform-proto/dist/v1.0/math-engine';
import { HealthService } from '../src/health/health.service';
import { MetadataStorage } from '../src/metadata-storage/metadata-storage.service';

describe('Math Engine (e2e)', () => {
  let app: INestApplication;
  let mathEngineController: MathEngineController;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    const moduleRef = await Test.createTestingModule({
      controllers: [MathEngineController],
      providers: [
        MathEngineService,
        { provide: RngService, useValue: mockRngService },
        HealthService,
        { provide: MetadataStorage, useValue: MockMetadataStorage },
      ],
    }).compile();

    mathEngineController = moduleRef.get<MathEngineController>(MathEngineController);
  });

  it('should start the microservice without errors', () => {
    try {
      expect(app).toBeDefined();
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error('Error during test:', error);
      throw error;
    }
  });

  it('should receive initial start up data and use it to execute the bet logic', async () => {
    const startupRequest = await mathEngineController.getStartupData({
      mathState: '{}',
      gameData: '{}',
      configuration: {},
    });

    const initialNumber = JSON.parse(startupRequest.gameData).initialNumber;

    expect(initialNumber).toBeDefined();
    expect(initialNumber).toBeLessThanOrEqual(10);
    expect(initialNumber).toBeGreaterThanOrEqual(1);

    const betRequest: ExecuteBetMathRequest = {
      gameData: JSON.stringify({
        number: initialNumber,
        isHighGuess: true,
        cashOut: false,
      }),
      mathState: JSON.stringify({ number: initialNumber }),
      buyIn: true,
      bet: 10,
    };

    const betResponse = await mathEngineController.executeBetMath(betRequest);

    const betGameDataResponse = JSON.parse(betResponse.gameData);

    expect(betResponse).toBeDefined();
    expect(betResponse).toHaveProperty('mathState');
    expect(betResponse).toHaveProperty('gameData');
    expect(betResponse).toHaveProperty('cashOut');
    expect(betResponse).toHaveProperty('win');
    expect(betGameDataResponse).toHaveProperty('newNumber');
  });
});
