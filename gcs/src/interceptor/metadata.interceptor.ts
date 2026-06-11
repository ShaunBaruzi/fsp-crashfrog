import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import { MetadataStorage } from '../metadata-storage/metadata-storage.service';

@Injectable()
export class MetadataInterceptor implements NestInterceptor {
  constructor(private readonly metadataStorage: MetadataStorage) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const rpcContext = context.switchToRpc();
    const grpcContext = rpcContext.getContext();
    const requestData = rpcContext.getData();

    const metadataMap = grpcContext.getMap();

    if (requestData?.gameId) {
      metadataMap['game-variant-id'] = requestData.gameId;
    }

    this.metadataStorage.metadataProperties = metadataMap;

    return next.handle();
  }
}
