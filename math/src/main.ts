import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { getProtoPath, getEnvironmentVariable } from '@flutter-global/fsp-core-common/dist';
import { Transport } from '@nestjs/microservices';
import { addReflectionToGrpcConfig } from 'nestjs-grpc-reflection';
import { getProtoDirFromCommonPackage } from './utils/helper-functions';
import {
  HEALTH_CHECK_METADATA,
  MATH_ENGINE_METADATA,
} from '@flutter-global/fsp-core-common/dist/constants/proto/v1.0/metadata';

export async function bootstrap() {
  const app = await NestFactory.createMicroservice(
    AppModule,
    addReflectionToGrpcConfig({
      transport: Transport.GRPC,
      options: {
        url: getEnvironmentVariable('GAME_MATH_ENDPOINT'),
        package: [MATH_ENGINE_METADATA.package, HEALTH_CHECK_METADATA.package],
        protoPath: [getProtoPath('v1.0', MATH_ENGINE_METADATA.name), getProtoPath('v1.0', HEALTH_CHECK_METADATA.name)],
        loader: {
          oneofs: true,
          keepCase: true,
          includeDirs: [getProtoDirFromCommonPackage()],
        },
      },
    })
  );

  await app.listen();
}
bootstrap();
