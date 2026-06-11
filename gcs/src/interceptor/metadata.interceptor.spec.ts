import { MetadataStorage } from '../metadata-storage/metadata-storage.service';
import { MetadataInterceptor } from '../interceptor/metadata.interceptor';
import { CallHandler, ExecutionContext } from '@nestjs/common';
import { lastValueFrom, of } from 'rxjs';
import { mockMetadataProperties, MockClsService } from '../utils/jest-mock.constants';
import { Test, TestingModule } from '@nestjs/testing';
import { ClsService } from 'nestjs-cls';

describe('MetadataInterceptor', () => {
  let interceptor: MetadataInterceptor;
  let metadataStorage: MetadataStorage;
  let mockExecutionContext: ExecutionContext;
  let next: CallHandler;
  let mockClsService: MockClsService;

  beforeEach(async () => {
    mockClsService = new MockClsService();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MetadataStorage,
        {
          provide: ClsService,
          useValue: mockClsService,
        },
      ],
    }).compile();
    metadataStorage = await module.resolve<MetadataStorage>(MetadataStorage);

    jest.spyOn(metadataStorage, 'metadataProperties', 'set');

    const mockContext = { getMap: jest.fn().mockReturnValue({ ...mockMetadataProperties }) };
    const mockRequestData = { gameId: 'test-game-id' };
    mockExecutionContext = {
      switchToRpc: jest.fn().mockReturnValue({ getContext: () => mockContext, getData: () => mockRequestData }),
    } as unknown as ExecutionContext;

    next = { handle: jest.fn().mockReturnValue(of('test')) };

    interceptor = new MetadataInterceptor(metadataStorage);
  });

  it('should set value on storage from gRPC context', async () => {
    await lastValueFrom(interceptor.intercept(mockExecutionContext, next));

    expect(mockExecutionContext.switchToRpc).toHaveBeenCalled();
    expect(metadataStorage.metadataProperties).toEqual({
      ...mockMetadataProperties,
      'game-variant-id': 'test-game-id',
    });
    expect(next.handle).toHaveBeenCalled();
  });

  it('should not set game-variant-id when gameId is not present in request data', async () => {
    const mockContext = { getMap: jest.fn().mockReturnValue({ ...mockMetadataProperties }) };
    const mockExecutionContextWithoutGameId = {
      switchToRpc: jest.fn().mockReturnValue({ getContext: () => mockContext, getData: () => ({}) }),
    } as unknown as ExecutionContext;

    await lastValueFrom(interceptor.intercept(mockExecutionContextWithoutGameId, next));

    expect(metadataStorage.metadataProperties).toEqual(mockMetadataProperties);
  });
});
