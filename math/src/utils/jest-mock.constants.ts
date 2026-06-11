export class MockClsService {
  private store = new Map();

  get(key: string): any {
    return this.store.get(key);
  }

  set(key: string, value: any): void {
    this.store.set(key, value);
  }
}

export const mockMetadataProperties = {
  operatorContext: 'jwt',
  sessionId: 'seshId123',
  traceId: '00-ab87edf1-ffa287bc89eff-01',
};
