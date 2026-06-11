import { Test } from '@nestjs/testing';
import { RngService } from '../src/rng/rng.service';
import { mockRngService } from './utils/spec.mock';

describe('RngService', () => {
  let rngService: RngService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [{ provide: RngService, useValue: mockRngService }],
    }).compile();

    rngService = moduleRef.get<RngService>(RngService);
  });

  it("should invoke rng microservice 'get' method and return a random number between 0 and 10", async () => {
    const result = await rngService.get();

    expect(result).toBeDefined();
    expect(result).toBeLessThanOrEqual(10);
    expect(result).toBeGreaterThanOrEqual(1);
  });
});
