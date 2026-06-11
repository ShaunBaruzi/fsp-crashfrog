import { Controller, Logger, UseInterceptors } from '@nestjs/common';
import { GrpcMethod, RpcException } from '@nestjs/microservices';
import { MathEngineService } from './math-engine.service';
import {
  ExecuteStepMathRequest,
  GetStartupDataResponse,
  GetStartupDataRequest,
  ExecuteBetMathRequest,
  ExecuteBetMathResponse,
  ExecuteStepMathResponse,
  ExecuteEndGameMathRequest,
  ExecuteEndGameMathResponse,
} from '@flutter-global/fsp-platform-proto/dist/v1.0/math-engine';
import { HealthService } from '../health/health.service';
import { MetadataInterceptor } from '../interceptor/metadata.interceptor';
import { HealthCheckResponse } from '@flutter-global/fsp-platform-proto/dist/v1.0/health';
import { Observable } from 'rxjs';

@Controller()
export class MathEngineController {
  private logger: Logger;
  constructor(
    private mathEngineService: MathEngineService,
    private healthService: HealthService
  ) {
    this.logger = new Logger();
  }

  @GrpcMethod('MathEngine', 'GetStartupData')
  @UseInterceptors(MetadataInterceptor)
  async getStartupData(startupData: GetStartupDataRequest): Promise<GetStartupDataResponse> {
    this.logger.log(`Received startup data: ${JSON.stringify(startupData)}.`);
    this.logger.log(`Received game configuration: ${JSON.stringify(startupData.configuration)}.`);
    let initialData = undefined;

    try {
      initialData = await this.mathEngineService.getStartupData(startupData);
    } catch (error) {
      const errorMessage = (error as RpcException).message;
      this.logger.error(`An error occurred while requesting an initial number: ${errorMessage}`);
      throw new RpcException(errorMessage);
    }

    this.logger.log(`The generated initial data is: ${JSON.stringify(initialData)}.`);

    return initialData;
  }

  @GrpcMethod('MathEngine', 'ExecuteBetMath')
  @UseInterceptors(MetadataInterceptor)
  async executeBetMath(executeBetMathRequest: ExecuteBetMathRequest): Promise<ExecuteBetMathResponse> {
    this.logger.log(`Received bet data: ${JSON.stringify(executeBetMathRequest)}.`);
    return await this.mathEngineService.executeBetMath(executeBetMathRequest);
  }

  @GrpcMethod('MathEngine', 'ExecuteStepMath')
  @UseInterceptors(MetadataInterceptor)
  async executeStepMath(executeStepMathRequest: ExecuteStepMathRequest): Promise<ExecuteStepMathResponse> {
    return await this.mathEngineService.executeStepMath(executeStepMathRequest);
  }

  @GrpcMethod('MathEngine', 'ExecuteEndGameMath')
  @UseInterceptors(MetadataInterceptor)
  async endGame(endGameRequest: ExecuteEndGameMathRequest): Promise<ExecuteEndGameMathResponse> {
    return await this.mathEngineService.endGame(endGameRequest);
  }

  @GrpcMethod('Health', 'Check')
  async healthCheck(): Promise<HealthCheckResponse> {
    return this.healthService.healthCheck();
  }

  @GrpcMethod('Health', 'Watch')
  async healthWatch(): Promise<Observable<HealthCheckResponse>> {
    return this.healthService.healthWatch();
  }
}
