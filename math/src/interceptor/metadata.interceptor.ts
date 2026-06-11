import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import { MetadataStorage } from '../metadata-storage/metadata-storage.service';
import { Metadata, MetadataOptions } from '@grpc/grpc-js';

@Injectable()
export class MetadataInterceptor implements NestInterceptor {
  constructor(private readonly metadataStorage: MetadataStorage) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const grpcContext: Metadata = context.switchToRpc().getContext();

    const metadataMap: MetadataOptions = grpcContext.getMap();

    this.metadataStorage.metadataProperties = metadataMap;

    return next.handle();
  }
}
