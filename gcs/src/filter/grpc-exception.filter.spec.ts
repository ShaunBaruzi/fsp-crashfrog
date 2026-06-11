import { ArgumentsHost } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { GrpcExceptionFilter } from './grpc-exception.filter';
import { lastValueFrom } from 'rxjs';
import { GameActionDataResponse } from '@flutter-global/fsp-platform-proto/dist/v1.0/game-engine';
import { ERROR_MAPPER } from '../utils/common.constants';
import { EMPTY_DESCRIPTION, UNAVAILABLE } from 'src/exception/grpc-exception.constants';
import { mockLoggerEnvVariables } from 'src/utils/jest-mock.constants';

describe('GrpcExceptionFilter', () => {
  let filter: GrpcExceptionFilter;

  beforeEach(() => {
    mockLoggerEnvVariables();
    filter = new GrpcExceptionFilter();
  });

  it('should be defined', () => {
    expect(filter).toBeDefined();
  });

  it('should catch exception that contain code and details', async () => {
    const errorObject = { code: 14, message: 'ECONNREFUSED' };
    const exception = new RpcException(errorObject);
    const host = {
      switchToRpc: jest.fn().mockReturnThis(),
      getResponse: jest.fn().mockReturnValue({
        status: jest.fn().mockReturnValue({
          send: jest.fn(),
        }),
      }),
    };

    const observable = filter.catch(exception, host as unknown as ArgumentsHost);
    const result = (await lastValueFrom(observable)) as GameActionDataResponse;

    expect(result).toBeDefined();
    expect(result.error).toBeDefined();
    expect(result.error?.description).toBeDefined();
    expect(result.error?.errorCode).toBeDefined();
    expect(result.error?.errorPayload).toBeDefined();
    expect(result.error?.description).toBe(UNAVAILABLE);
    expect(result.error?.errorCode).toBe(ERROR_MAPPER[errorObject.code]);
  });

  it('should catch exception with unknown error code and responde with 500', async () => {
    const errorObject = { code: 73, message: 'UNKNOWN' };
    const exception = new RpcException(errorObject);
    const host = {
      switchToRpc: jest.fn().mockReturnThis(),
      getResponse: jest.fn().mockReturnValue({
        status: jest.fn().mockReturnValue({
          send: jest.fn(),
        }),
      }),
    };

    const observable = filter.catch(exception, host as unknown as ArgumentsHost);
    const result = (await lastValueFrom(observable)) as GameActionDataResponse;

    expect(result).toBeDefined();
    expect(result.error).toBeDefined();
    expect(result.error?.description).toBeDefined();
    expect(result.error?.errorCode).toBeDefined();
    expect(result.error?.errorPayload).toBeDefined();
    expect(result.error?.description).toBe('Internal server error');
    expect(result.error?.errorCode).toBe(500);
  });

  it('should catch exception with no error message and respond with "Internal server error" and 500 for the error code', async () => {
    const exception = new RpcException('');
    const host = {
      switchToRpc: jest.fn().mockReturnThis(),
      getResponse: jest.fn().mockReturnValue({
        status: jest.fn().mockReturnValue({
          send: jest.fn(),
        }),
      }),
    };

    const observable = filter.catch(exception, host as unknown as ArgumentsHost);
    const result = (await lastValueFrom(observable)) as GameActionDataResponse;

    expect(result).toBeDefined();
    expect(result.error).toBeDefined();
    expect(result.error?.description).toBeDefined();
    expect(result.error?.errorCode).toBeDefined();
    expect(result.error?.errorPayload).toBeDefined();
    expect(result.error?.description).toBe('Internal server error');
    expect(result.error?.errorCode).toBe(500);
  });

  it('should return an "Internal server error" description if the description provided is null or undefined', () => {
    const mockDescription = undefined;

    const result = filter['assignDescription'](mockDescription);

    expect(result).toBe('Internal server error');
  });

  it('should return the actual error description if the description provided anything besides null or undefined', () => {
    const mockDescription = EMPTY_DESCRIPTION;

    const result = filter['assignDescription'](mockDescription);

    expect(result).toBe(EMPTY_DESCRIPTION);
  });
});
