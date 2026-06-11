import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import configuration, { Configuration, ENV_CONFIG, EnvConfig } from './configuration/configuration';
import { GrpcReflectionModule } from 'nestjs-grpc-reflection';
import { gameMachineFactory, grpcConfigFactory } from './utils/helper-functions';
import { GameEngineController } from './game-engine/game-engine.controller';
import { GameEngineService } from './game-engine/game-engine.service';
import { MetadataStorage } from './metadata-storage/metadata-storage.service';
import { StateManagerService } from './state-manager/state-manager.service';
import { RoundService } from './round/round.service';
import { MACHINE_FACTORY } from './utils/common.constants';
import { StateMachineService } from './state-machine/state-machine.service';
import { MachineContextService } from './state-machine/machine-context.service';
import { MathService } from './math-engine/math.service';
import { GameMathService } from './math-engine/game-math.service';
import { CasinoService } from './casino/casino.service';
import { TransactionalDataService } from './state-machine/transactional-data.service';
import { ClientsModule, GrpcOptions, Transport } from '@nestjs/microservices';
import {
  CoreLogger,
  getEnvironmentVariable,
  getProtoPath,
  GrpcHealthCheckModule,
} from '@flutter-global/fsp-core-common';
import { WAGERING_METADATA } from '@flutter-global/fsp-core-common/dist/constants/proto/v1.0/metadata';
import { SessionManagerService } from './session-manager/session-manager.service';
import { ClsInterceptor, ClsModule } from 'nestjs-cls';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { CriticalCasinoService } from './casino/critical-casino.service';
import { CriticalMachineContextService } from './state-machine/critical-machine-context.service';
import { JackpotEngineService } from './jackpot-engine/jackpot-engine.service';

@Module({
  imports: [
    ClsModule.forRoot({
      global: true,
    }),
    ConfigModule.forRoot({ isGlobal: true, load: [configuration] }),
    ClientsModule.registerAsync([
      {
        name: 'WageringServiceClient',
        inject: [ConfigService],
        useFactory: async (configurationService: ConfigService<Configuration, true>): Promise<GrpcOptions> => ({
          transport: Transport.GRPC,
          options: {
            package: WAGERING_METADATA.package,
            protoPath: getProtoPath('v1.0', WAGERING_METADATA.name),
            url: configurationService.get<EnvConfig>(ENV_CONFIG).wageringEndpoint,
          },
        }),
      },
    ]),
    GrpcReflectionModule.registerAsync({
      useFactory: grpcConfigFactory,
      inject: [ConfigService],
    }),
    GrpcHealthCheckModule.register({
      serviceUri: getEnvironmentVariable('GCS_ENDPOINT'),
      providers: [
        {
          provide: 'CORE_LOGGER',
          useClass: CoreLogger,
        },
      ],
    }),
  ],
  controllers: [GameEngineController],
  providers: [
    {
      provide: APP_INTERCEPTOR,
      useClass: ClsInterceptor,
    },
    MachineContextService,
    CriticalMachineContextService,
    StateMachineService,
    GameEngineService,
    MetadataStorage,
    RoundService,
    MathService,
    StateManagerService,
    SessionManagerService,
    GameMathService,
    TransactionalDataService,
    CasinoService,
    CriticalCasinoService,
    JackpotEngineService,
    {
      provide: MACHINE_FACTORY,
      useFactory: gameMachineFactory,
      inject: [StateMachineService, MachineContextService],
    },
    {
      provide: 'CORE_LOGGER',
      useClass: CoreLogger,
    },
  ],
})
export class AppModule {}
