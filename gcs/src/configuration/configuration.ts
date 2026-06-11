import { CoreLogger, getEnvironmentVariable } from '@flutter-global/fsp-core-common';

export const ENV_CONFIG = 'envConfig';
export const JACKPOT_CONFIG = 'jackpotConfig';
export const LOGGER_CONFIG = 'loggerConfig';

export default (): Configuration => {
  const logger = new CoreLogger();
  try {
    const isJackpotGame = (process.env['IS_JACKPOT_GAME'] || '').toLowerCase() === 'true';
    const jackpotConfig: JackpotConfig = {
      isJackpotGame,
      jackpotEngineEndpoint: '',
      jackpotWinPlaceholder: '',
    };

    if (isJackpotGame) {
      jackpotConfig.jackpotEngineEndpoint = getEnvironmentVariable('JACKPOT_ENGINE_ENDPOINT');
      jackpotConfig.jackpotWinPlaceholder = getEnvironmentVariable('JKP_WIN_PLACEHOLDER');
    }

    const config: Configuration = {
      [ENV_CONFIG]: {
        gcsEndpoint: getEnvironmentVariable('GCS_ENDPOINT'),
        sessionEndpoint: getEnvironmentVariable('SESSION_ENDPOINT'),
        stateEndpoint: getEnvironmentVariable('STATE_ENDPOINT'),
        mathEndpoint: getEnvironmentVariable('GAME_MATH_ENDPOINT'),
        wageringEndpoint: getEnvironmentVariable('WAGERING_ENDPOINT'),
        gameVersion: getEnvironmentVariable('GAME_VERSION'),
        env: getEnvironmentVariable('ENV'),
        serviceName: getEnvironmentVariable('SERVICE_NAME'),
      },
      [JACKPOT_CONFIG]: jackpotConfig,
      [LOGGER_CONFIG]: {
        logLevel: process.env['LOG_LEVEL'],
        logColorize: process.env['LOG_COLORIZE'],
        logPrettyPrint: process.env['LOG_PRETTY_PRINT'],
      },
    };
    logger.info('Successfully loaded the configuration data', { context: config });
    return config;
  } catch (error: unknown) {
    logger.fatal('Invalid configuration settings.', { err: error });
    process.exit(1);
  }
};
export interface Configuration {
  envConfig: EnvConfig;
  jackpotConfig: JackpotConfig;
  loggerConfig: LoggerConfig;
}

export interface EnvConfig {
  gcsEndpoint: string;
  sessionEndpoint: string;
  stateEndpoint: string;
  mathEndpoint: string;
  wageringEndpoint: string;
  gameVersion: string;
  env: string;
  serviceName: string;
}

export interface JackpotConfig {
  isJackpotGame: boolean;
  jackpotEngineEndpoint: string;
  jackpotWinPlaceholder: string;
}

export interface LoggerConfig {
  logLevel: string | undefined;
  logPrettyPrint: string | undefined;
  logColorize: string | undefined;
}
