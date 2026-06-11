import { mockLoggerEnvVariables } from 'src/utils/jest-mock.constants';
import configFactory, { Configuration } from './configuration';
import { getEnvironmentVariable } from '@flutter-global/fsp-core-common';

const mockExit = jest.spyOn(process, 'exit').mockImplementation(((code?: number) => {
  throw new Error(`process.exit(${code})`);
}) as never);

afterAll(() => {
  mockExit.mockRestore();
});

it('should return the correct configuration and log info on success', () => {
  mockLoggerEnvVariables();

  (getEnvironmentVariable as jest.Mock).mockImplementation((key: string) => {
    const variableValue = `${key}_value`;
    process.env[key] = variableValue;
    return variableValue;
  });

  const config: Configuration = configFactory();

  expect(config).toEqual<Configuration>({
    envConfig: {
      gcsEndpoint: getEnvironmentVariable('GCS_ENDPOINT'),
      sessionEndpoint: getEnvironmentVariable('SESSION_ENDPOINT'),
      stateEndpoint: getEnvironmentVariable('STATE_ENDPOINT'),
      mathEndpoint: getEnvironmentVariable('GAME_MATH_ENDPOINT'),
      wageringEndpoint: getEnvironmentVariable('WAGERING_ENDPOINT'),
      gameVersion: getEnvironmentVariable('GAME_VERSION'),
      env: getEnvironmentVariable('ENV'),
      serviceName: getEnvironmentVariable('SERVICE_NAME'),
    },
    loggerConfig: {
      logLevel: process.env['LOG_LEVEL'],
      logColorize: process.env['LOG_COLORIZE'],
      logPrettyPrint: process.env['LOG_PRETTY_PRINT'],
    },
    jackpotConfig: {
      isJackpotGame: (process.env['IS_JACKPOT_GAME'] || '').toLowerCase() === 'true',
      jackpotEngineEndpoint: process.env['JACKPOT_ENGINE_ENDPOINT'] || '',
      jackpotWinPlaceholder: process.env['JKP_WIN_PLACEHOLDER'] || '',
    },
  });

  expect(mockExit).not.toHaveBeenCalled();
});

it('should log fatal and exit process on error', () => {
  (getEnvironmentVariable as jest.Mock).mockImplementation(() => {
    throw new Error('Some environment error');
  });

  try {
    configFactory();
    fail('Expected configFactory to throw due to process.exit being called.');
  } catch (err: unknown) {}

  expect(mockExit).toHaveBeenCalled();
});
