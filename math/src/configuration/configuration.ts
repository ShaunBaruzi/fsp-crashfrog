import 'dotenv/config';
import { NumberInterval } from 'src/interface/interface';
import { getEnvironmentVariable } from '@flutter-global/fsp-core-common';
import { Logger } from '@nestjs/common';
const logger = new Logger('configuration.ts');

export default () => {
  try {
    logger.log('Reading configuration files...');
    const config: Configuration = {
      envConfig: {
        mathEndpoint: getEnvironmentVariable('GAME_MATH_ENDPOINT'),
        rngEndpoint: getEnvironmentVariable('RNG_ENDPOINT'),
        env: getEnvironmentVariable('ENV'),
        serviceName: getEnvironmentVariable('SERVICE_NAME'),
      },
      loggerConfig: {
        logLevel: process.env['LOG_LEVEL'],
        logColorize: process.env['LOG_COLORIZE'],
        logPrettyPrint: process.env['LOG_PRETTY_PRINT'],
      },
    };
    logger.verbose(config);
    return config;
  } catch (error: unknown) {
    logger.error(`Invalid configuration settings: ${(error as Error).message}`);
    process.exit(1);
  }
};
export interface Configuration {
  envConfig: EnvConfig;
  loggerConfig: LoggerConfig;
}

export interface EnvConfig {
  mathEndpoint: string;
  rngEndpoint: string;
  env: string;
  serviceName: string;
}

export interface LoggerConfig {
  logLevel: string | undefined;
  logPrettyPrint: string | undefined;
  logColorize: string | undefined;
}

export const ENV_CONFIG = 'envConfig';
export const LOGGER_CONFIG = 'loggerConfig';

export const NUMBER_INTERVAL: NumberInterval = {
  min: 1,
  max: 10,
};

export const COMMUNICATION = {
  code: 13,
  message: `There's an error in the communication between the Math Engine and RNG.`,
};

export const INVALID_NUMBER = {
  code: 3,
  message: `Invalid 'Bet' configuration. Expecting a number within the interval [${NUMBER_INTERVAL.min}, ${NUMBER_INTERVAL.max}].`,
};

export const INVALID_CHOICE = {
  code: 3,
  message: `Invalid 'Bet' configuration. Expecting a boolean choice for 'isHighChoice'.`,
};

export const INVALID_RNG_RESPONSE = {
  code: 13,
  message: `Invalid response received from the RNG service. Please try again.`,
};

export const BET_EXCEPTION = {
  code: 3,
  message: `Something went wrong when executing the 'Bet' business logic.`,
};

export const STARTUP_EXCEPTION = {
  code: 3,
  message: `Something went wrong when executing the 'Startup' business logic.`,
};

export const PARSE_EXCEPTION = {
  code: 3,
  message: `Parse error when trying to parse the 'Bet' configuration.`,
};
