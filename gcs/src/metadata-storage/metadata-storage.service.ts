import { MetadataOptions } from '@grpc/grpc-js';

import { Injectable } from '@nestjs/common';
import { ClsService } from 'nestjs-cls';

@Injectable()
export class MetadataStorage {
  constructor(private readonly clsService: ClsService) {}

  set metadataProperties(metadataProperties: MetadataOptions) {
    this.clsService.set('metadataProperties', metadataProperties);
  }

  get metadataProperties(): MetadataOptions {
    return this.clsService.get('metadataProperties');
  }
}
