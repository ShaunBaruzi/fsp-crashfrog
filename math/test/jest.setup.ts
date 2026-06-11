import { mockMathEngineEndpoint } from './utils/jest.mock.constants';

jest.mock('@flutter-global/fsp-core-common', () => ({
  ...jest.requireActual('@flutter-global/fsp-core-common'),
  getEnvironmentVariable: jest.fn().mockImplementation(key => {
    if (key === 'GCS_ENDPOINT') return mockMathEngineEndpoint;

    return null;
  }),
}));
