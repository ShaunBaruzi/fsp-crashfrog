import { CallHandler, ExecutionContext, HttpStatus } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { lastValueFrom, Observable, throwError } from 'rxjs';
import { GrpcExceptionInterceptor } from '../exception/grpc-exception.interceptor';
import { CustomInternalError } from '@flutter-global/fsp-core-common/dist/utils/errors/grpc-error';
import { mockLoggerEnvVariables } from 'src/utils/jest-mock.constants';

describe('GrpcExceptionInterceptor', () => {
  let interceptor: GrpcExceptionInterceptor;
  let loggerSpy: jest.SpyInstance;
  let executionContextMock: ExecutionContext;
  let callHandlerMock: { handle: jest.Mock };

  beforeEach(() => {
    mockLoggerEnvVariables();
    interceptor = new GrpcExceptionInterceptor();
    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-ignore
    loggerSpy = jest.spyOn(interceptor.logger, 'error');
    executionContextMock = {} as ExecutionContext;
    callHandlerMock = { handle: jest.fn() };
  });

  it('should catch an error with details and code, log it, and throw as RpcException', done => {
    const errorMessage = 'Generic Error';
    const error = { details: errorMessage, code: 500 };
    callHandlerMock.handle.mockReturnValue(throwError(() => error));

    (interceptor.intercept(executionContextMock, callHandlerMock) as Observable<unknown>)
      .toPromise()
      .then(() => {
        done.fail('Expected error to be thrown.');
      })
      .catch(err => {
        expect(err).toBeInstanceOf(RpcException);
        expect(loggerSpy).toHaveBeenCalledWith(errorMessage, { err: error });
        done();
      });
  });

  it('should log and rethrow the error if it does not have details and code', done => {
    const errorMessage = 'Exception caught by the GrpcExceptionInterceptor.';
    const error = { error: errorMessage };
    callHandlerMock.handle.mockReturnValue(throwError(() => error));

    (interceptor.intercept(executionContextMock, callHandlerMock) as Observable<unknown>)
      .toPromise()
      .then(() => {
        done.fail('Expected error to be thrown.');
      })
      .catch(err => {
        expect(err).toBeInstanceOf(Object);
        expect(err).toEqual(error);
        expect(loggerSpy).toHaveBeenCalledWith(errorMessage, { err: error });
        done();
      });
  });

  it('should throw RpcException with code 13 and message INTERNAL for "Call cancelled" grpc-js error', async () => {
    const errorMessage = 'Call cancelled';
    const error = { error: { message: errorMessage, code: 499 } };

    const mockNext: Partial<CallHandler> = {
      handle: jest.fn().mockReturnValue(throwError(() => error)),
    };

    const result = interceptor.intercept({} as ExecutionContext, mockNext as CallHandler) as Observable<unknown>;
    await expect(lastValueFrom(result)).rejects.toThrow(RpcException);
    await expect(lastValueFrom(result)).rejects.toThrow(expect.any(RpcException));

    const thrownError = (await lastValueFrom(result).catch(err => err)) as RpcException;
    expect(thrownError.getError()).toEqual(expect.objectContaining(CustomInternalError()));
  });

  it('should throw RpcException with code 13 and message INTERNAL for "Bandwidth exhausted or memory limit exceeded" grpc-js error', async () => {
    const errorMessage = 'Bandwidth exhausted or memory limit exceeded';
    const error = { error: { message: errorMessage, code: HttpStatus.TOO_MANY_REQUESTS } };

    const mockNext: Partial<CallHandler> = {
      handle: jest.fn().mockReturnValue(throwError(() => error)),
    };

    const result = interceptor.intercept({} as ExecutionContext, mockNext as CallHandler) as Observable<unknown>;
    await expect(lastValueFrom(result)).rejects.toThrow(RpcException);
    await expect(lastValueFrom(result)).rejects.toThrow(expect.any(RpcException));

    const thrownError = (await lastValueFrom(result).catch(err => err)) as RpcException;
    expect(thrownError.getError()).toEqual(expect.objectContaining(CustomInternalError()));
  });

  it('should throw RpcException with code 13 and message INTERNAL for "Protocol not secure enough" grpc-js error', async () => {
    const errorMessage = 'Protocol not secure enough';
    const error = { error: { message: errorMessage, code: HttpStatus.FORBIDDEN } };

    const mockNext: Partial<CallHandler> = {
      handle: jest.fn().mockReturnValue(throwError(() => error)),
    };

    const result = interceptor.intercept({} as ExecutionContext, mockNext as CallHandler) as Observable<unknown>;
    await expect(lastValueFrom(result)).rejects.toThrow(RpcException);
    await expect(lastValueFrom(result)).rejects.toThrow(expect.any(RpcException));

    const thrownError = (await lastValueFrom(result).catch(err => err)) as RpcException;
    expect(thrownError.getError()).toEqual(expect.objectContaining(CustomInternalError()));
  });

  it('should throw RpcException with code 13 and message INTERNAL for "Stream refused by server" grpc-js error', async () => {
    const errorMessage = 'Stream refused by server';
    const error = { error: { message: errorMessage, code: HttpStatus.SERVICE_UNAVAILABLE } };

    const mockNext: Partial<CallHandler> = {
      handle: jest.fn().mockReturnValue(throwError(() => error)),
    };

    const result = interceptor.intercept({} as ExecutionContext, mockNext as CallHandler) as Observable<unknown>;
    await expect(lastValueFrom(result)).rejects.toThrow(RpcException);
    await expect(lastValueFrom(result)).rejects.toThrow(expect.any(RpcException));

    const thrownError = (await lastValueFrom(result).catch(err => err)) as RpcException;
    expect(thrownError.getError()).toEqual(expect.objectContaining(CustomInternalError()));
  });

  afterEach(() => {
    jest.clearAllMocks();
  });
});
