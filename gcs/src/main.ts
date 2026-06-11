import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { getProtoPath, getEnvironmentVariable } from '@flutter-global/fsp-core-common';
import { Transport } from '@nestjs/microservices';
import { addReflectionToGrpcConfig } from 'nestjs-grpc-reflection';
import { getProtoDirFromCommonPackage } from './utils/helper-functions';
import {
  GAME_ENGINE_METADATA,
  HEALTH_CHECK_METADATA,
} from '@flutter-global/fsp-core-common/dist/constants/proto/v1.0/metadata';

export async function bootstrap(): Promise<void> {
  const app = await NestFactory.createMicroservice(
    AppModule,
    addReflectionToGrpcConfig({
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
    })
  );

  await app.listen();
}
bootstrap();
