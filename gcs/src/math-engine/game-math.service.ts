import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { lastValueFrom } from 'rxjs';
import { ENV_CONFIG, EnvConfig } from '../configuration/configuration';
import { getServiceFromProto } from '@flutter-global/fsp-core-common';
import { MATH_ENGINE_METADATA } from '@flutter-global/fsp-core-common/dist/constants/proto/v1.0/metadata';
import {
  GetStartupDataRequest,
  GetStartupDataResponse,
  MathEngineClient,
  ExecuteBetMathRequest,
  ExecuteBetMathResponse,
  ExecuteStepMathRequest,
  ExecuteStepMathResponse,
  ExecuteEndGameMathRequest,
  ExecuteEndGameMathResponse,
} from '@flutter-global/fsp-platform-proto/dist/v1.0/math-engine';
import { Metadata } from '@grpc/grpc-js';

@Injectable()
export class GameMathService {
  private readonly gameMathService: MathEngineClient;

  private readonly mathEndpoint: string;

  constructor(private readonly configService: ConfigService<EnvConfig, true>) {
    this.mathEndpoint = this.configService.get<EnvConfig>(ENV_CONFIG, { infer: true }).mathEndpoint;
    this.gameMathService = getServiceFromProto<MathEngineClient>(
      MATH_ENGINE_METADATA.name,
      MATH_ENGINE_METADATA.package,
      MATH_ENGINE_METADATA.service,
      this.mathEndpoint,
      'v1.0'
    );
  }

  async getStartupData(startupData: GetStartupDataRequest, metadata: Metadata): Promise<GetStartupDataResponse> {
    return lastValueFrom(this.gameMathService.getStartupData(startupData, metadata));
  }

  async bet(betMathRequest: ExecuteBetMathRequest, metadata: Metadata): Promise<ExecuteBetMathResponse> {
    return lastValueFrom(this.gameMathService.executeBetMath(betMathRequest, metadata));
  }

  async step(stepMathRequest: ExecuteStepMathRequest, metadata: Metadata): Promise<ExecuteStepMathResponse> {
    return lastValueFrom(this.gameMathService.executeStepMath(stepMathRequest, metadata));
  }

  async endGame(endGameData: ExecuteEndGameMathRequest, metadata: Metadata): Promise<ExecuteEndGameMathResponse> {
    return lastValueFrom(this.gameMathService.executeEndGameMath(endGameData, metadata));
  }
}
