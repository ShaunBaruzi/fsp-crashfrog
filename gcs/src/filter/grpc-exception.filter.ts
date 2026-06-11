import { ErrorResponse } from '@flutter-global/fsp-platform-proto/dist/v1.0/common';
import { ArgumentsHost, Catch, RpcExceptionFilter } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { Observable, of } from 'rxjs';
import { ERROR_MAPPER } from '../utils/common.constants';
import { ErrorTypes } from '@flutter-global/fsp-core-common/dist/utils/errors/grpc-error';
import { ErrorMessageGrpcCode } from 'src/interface/interface';
import { UNAVAILABLE } from 'src/exception/grpc-exception.constants';
import { CoreLogger } from '@flutter-global/fsp-core-common';

@Catch()
export class GrpcExceptionFilter implements RpcExceptionFilter {
  private logger = new CoreLogger();

  catch(exception: RpcException, _host: ArgumentsHost): Observable<unknown> {
    this.logger.error('Exception caught by the GrpcExceptionFilter', { err: exception });

    const exceptionObject = exception.getError() as {
      message?: string;
      description?: string;
      code?: number;
      errorCode?: number;
      errorMessage?: string;
    };

    this.logger.error(
      `Exception caught having the code ${exceptionObject.code} and the message: ${exceptionObject.description || exceptionObject.message}`,
      { err: exception }
    );

    let errorCode = exceptionObject.errorCode || 500;
    let description = this.assignDescription(exceptionObject.description);

    if (exceptionObject.code) {
      errorCode = this.convertRpcCodeToHttpCode(exceptionObject.code);
    }

    if (exceptionObject?.message && exceptionObject.message.includes('ECONNREFUSED')) {
      description = UNAVAILABLE;
    }

    const result: { error: ErrorResponse } = {
      error: {
        description: description,
        errorCode,
        errorPayload: {},
        errorMessage:
          exceptionObject.errorMessage ??
          this.errorMessageMapper(exceptionObject?.message as string, exceptionObject?.code),
      },
    };
    this.logger.debug('Sending error response to client: ', result);

    return of(result);
  }

  private assignDescription(description: string | undefined): string {
    if (description === undefined || description === null) return 'Internal server error';

    return description;
  }

  private convertRpcCodeToHttpCode(code: number): number {
    return ERROR_MAPPER[code] ?? 500;
  }

  private errorMessageMapper(message: string, code?: number): string {
    if (Object.values(ErrorTypes).includes(message as ErrorTypes)) {
      return message;
    }

    if (code && Object.values(ErrorMessageGrpcCode).includes(code)) {
      const errorMessageCode = Object.entries(ErrorMessageGrpcCode).find(([_, value]) => value === code);
      return errorMessageCode ? errorMessageCode[0] : ErrorTypes.Unknown;
    }

    return ErrorTypes.Unknown;
  }
}
