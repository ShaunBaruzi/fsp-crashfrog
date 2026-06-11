import { Test, TestingModule } from '@nestjs/testing';
import { INestMicroservice } from '@nestjs/common';
import { AppModule } from '../src/app.module';
import { getEnvironmentVariable, getProtoPath } from '@flutter-global/fsp-core-common';
import { Transport } from '@nestjs/microservices';
import { getProtoDirFromCommonPackage } from '../src/utils/helper-functions';
import {
  GAME_ENGINE_METADATA,
  HEALTH_CHECK_METADATA,
} from '@flutter-global/fsp-core-common/dist/constants/proto/v1.0/metadata';

describe('App (e2e)', (): void => {
  let app: INestMicroservice;
  beforeAll(async (): Promise<void> => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestMicroservice({
      transport: Transport.GRPC,
      options: {
        url: getEnvironmentVariable('GCS_ENDPOINT'),
        package: [GAME_ENGINE_METADATA.package, HEALTH_CHECK_METADATA.package],
        protoPath: [getProtoPath('v1.0', GAME_ENGINE_METADATA.name), getProtoPath('v1.0', HEALTH_CHECK_METADATA.name)],
        loader: {
          oneofs: true,
          keepCase: true,
          includeDirs: [...getProtoDirFromCommonPackage()],
        },
      },
    });
    await app.listen();
  });

  afterAll(async (): Promise<void> => {
    await app.close();
  });

  it('should start the microservice without errors', () => {
    try {
      expect(app).toBeDefined();
    } catch (error) {
      console.error('Error during test:', error);
      throw error; // Rethrow the error to mark the test as failed
    }
  });
});
