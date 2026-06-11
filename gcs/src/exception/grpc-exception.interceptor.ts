import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { Observable, catchError, throwError } from 'rxjs';
import { isNestedCommonRpcException } from 'src/utils/helper-functions';
import { GRPC_JS_LIBRARY_ERROR_MESSAGES } from './grpc-exception.constants';
import { CustomInternalError } from '@flutter-global/fsp-core-common/dist/utils/errors/grpc-error';
import { CoreLogger } from '@flutter-global/fsp-core-common';

@Injectable()
export class GrpcExceptionInterceptor implements NestInterceptor {
  private logger = new CoreLogger();

  intercept(_: ExecutionContext, next: CallHandler<unknown>): Observable<unknown> | Promise<Observable<unknown>> {
    return next.handle().pipe(
      catchError(exception => {
        if (isNestedCommonRpcException(exception)) {
          const message = exception.error.message;

          if (GRPC_JS_LIBRARY_ERROR_MESSAGES.some(errMsg => message.includes(errMsg))) {
            throw new RpcException(CustomInternalError());
          }
        }

        if ('details' in exception && 'code' in exception) {
          this.logger.error(exception.details, { err: exception });
          throw new RpcException(exception);
        }

        this.logger.error(`Exception caught by the GrpcExceptionInterceptor.`, { err: exception });
        return throwError(() => exception);
      })
    );
  }
}
