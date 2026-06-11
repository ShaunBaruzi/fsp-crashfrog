import { Test, TestingModule } from '@nestjs/testing';
import { MetadataStorage } from './metadata-storage.service';
import { ClsService } from 'nestjs-cls';
import { MockClsService } from '../utils/jest-mock.constants';

describe('MetadataStorage', () => {
  let service: MetadataStorage;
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

    service = await module.resolve<MetadataStorage>(MetadataStorage);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should store and retrieve metadata properties', () => {
    const metadata = { testKey: 'testValue' };

    mockClsService.set('metadataProperties', metadata);

    expect(service.metadataProperties).toEqual(metadata);
  });
});
