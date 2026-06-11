import { Module } from '@nestjs/common';
import { MathEngineController } from './math-engine.controller';
import { MathEngineService } from './math-engine.service';
import { RngService } from '../rng/rng.service';
import { HealthService } from '../health/health.service';
import { MetadataStorage } from '../metadata-storage/metadata-storage.service';
import { ClsInterceptor, ClsModule } from 'nestjs-cls';
import { APP_INTERCEPTOR } from '@nestjs/core';

@Module({
  imports: [
    ClsModule.forRoot({
      global: true,
    }),
  ],
  controllers: [MathEngineController],
  providers: [
    MathEngineService,
    RngService,
    HealthService,
    MetadataStorage,
    {
      provide: APP_INTERCEPTOR,
      useClass: ClsInterceptor,
    },
  ],
})
export class MathEngineModule {}
