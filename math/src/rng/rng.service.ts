import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { lastValueFrom } from 'rxjs';
import {
  GetFixedRangeRequest,
  RangeResponse,
  RngServiceClient,
} from '@flutter-global/fsp-platform-proto/dist/v0.2/rng';
import { COMMUNICATION, ENV_CONFIG, EnvConfig } from '../configuration/configuration';
import { getServiceFromProto } from '@flutter-global/fsp-core-common';
import { RNG_PROTO_METADATA } from '@flutter-global/fsp-core-common/dist/constants/proto/v0.2/metadata';
import { RpcException } from '@nestjs/microservices';
import { Metadata } from '@grpc/grpc-js';
import { MetadataStorage } from '../metadata-storage/metadata-storage.service';
import { buildGRPCMetadata } from '../utils/helper-functions';

@Injectable()
export class RngService {
  private grpcRngService: RngServiceClient;

  private rngEndpoint: string;

  private metadata;

  constructor(
    private readonly configService: ConfigService<EnvConfig, true>,
    private metadataStorage: MetadataStorage
  ) {
    this.rngEndpoint = this.configService.get<EnvConfig>(ENV_CONFIG, { infer: true }).rngEndpoint;

    this.grpcRngService = getServiceFromProto<RngServiceClient>(
      RNG_PROTO_METADATA.name,
      RNG_PROTO_METADATA.package,
      RNG_PROTO_METADATA.service,
      this.rngEndpoint,
      'v0.2'
    );

    this.metadata = new Metadata();
  }

  async get(): Promise<number> {
    buildGRPCMetadata(this.metadata, this.metadataStorage.metadataProperties);

    try {
      const initialConfig: GetFixedRangeRequest = {
        count: 1,
        max: '10',
      };

      const rngResponse: RangeResponse = await lastValueFrom(
        this.grpcRngService.getRandomNumbersInFixedRange(initialConfig, this.metadata)
      );

      if (rngResponse.error) {
        throw new RpcException(`RNG service thrown an error: ${rngResponse.error.description}`);
      }

      const randomNumber = rngResponse.payload?.result[0];

      return parseInt(randomNumber as string);
    } catch (error) {
      throw new RpcException(COMMUNICATION);
    }
  }
}
