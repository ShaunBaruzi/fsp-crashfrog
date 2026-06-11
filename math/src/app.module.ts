import { Module } from '@nestjs/common';
import { MathEngineModule } from './math-engine/math-engine.module';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { GrpcReflectionModule, addReflectionToGrpcConfig } from 'nestjs-grpc-reflection';
import { GrpcOptions, Transport } from '@nestjs/microservices';
import { getProtoPath } from '@flutter-global/fsp-core-common';
import configuration, { Configuration, ENV_CONFIG, EnvConfig } from './configuration/configuration';
import { getProtoDirFromCommonPackage } from './utils/helper-functions';
import {
  HEALTH_CHECK_METADATA,
  MATH_ENGINE_METADATA,
} from '@flutter-global/fsp-core-common/dist/constants/proto/v1.0/metadata';

@Module({
  imports: [
    MathEngineModule,
    ConfigModule.forRoot({ isGlobal: true, load: [configuration] }),
    GrpcReflectionModule.registerAsync({
      useFactory: async (configService: any) => {
        const grpcClientOptions: GrpcOptions = addReflectionToGrpcConfig({
          transport: Transport.GRPC,
          options: {
            package: [MATH_ENGINE_METADATA.package, HEALTH_CHECK_METADATA.package],
            protoPath: [
              getProtoPath('v1.0', MATH_ENGINE_METADATA.name),
              getProtoPath('v1.0', HEALTH_CHECK_METADATA.name),
            ],
            url: (configService as ConfigService<Configuration, true>).get<EnvConfig>(ENV_CONFIG).mathEndpoint,
            loader: {
              oneofs: true,
              keepCase: true,
              includeDirs: [getProtoDirFromCommonPackage()],
            },
          },
        });
        return grpcClientOptions;
      },
      inject: [ConfigService],
    }),
  ],
})
export class AppModule {}
