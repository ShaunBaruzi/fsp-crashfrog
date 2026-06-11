import { CoreLogger, getProtoPath } from '@flutter-global/fsp-core-common';
import {
  GAME_ENGINE_METADATA,
  HEALTH_CHECK_METADATA,
} from '@flutter-global/fsp-core-common/dist/constants/proto/v1.0/metadata';
import { CancelResponse } from '@flutter-global/fsp-platform-proto/dist/v1.0/wagering';
import { GameSessionStateSnapshot, TransactionalData } from '@flutter-global/fsp-platform-proto/dist/v1.0/game-state';
import { Metadata, MetadataOptions, MetadataValue } from '@grpc/grpc-js';
import { ConfigService } from '@nestjs/config';
import { GrpcOptions, RpcException, Transport } from '@nestjs/microservices';
import { addReflectionToGrpcConfig } from 'nestjs-grpc-reflection';
import { delay, Observable, Subject } from 'rxjs';
import { Configuration, ENV_CONFIG, EnvConfig } from '../configuration/configuration';
import {
  BAD_ACTION,
  EMPTY_DESCRIPTION,
  INVALID_JACKPOT_CONFIGURATION,
  UNAVAILABLE,
} from '../exception/grpc-exception.constants';
import {
  ClientEventResponse,
  GameContext,
  GameEventType,
  GameMachineCreator,
  GameRequestWithResponsePayload,
  GameState,
  GameStateContext,
  GameStateObject,
  GcsErrorResponse,
  GenericEventResponse,
  JackpotStateObject,
  JackpotThemeConfig,
  LoggingContext,
  MachineEvent,
  PlaceBetRequest,
  StepDrawRequest,
  StepGameDataResponse,
  StepRequestDto,
  WagerRequestDto,
} from '../interface/interface';
import { MachineContextService } from '../state-machine/machine-context.service';
import { StateMachine } from '../state-machine/state-machine';
import { StateMachineService } from '../state-machine/state-machine.service';
import { Timestamp } from '@grpc/grpc-js/build/src/generated/google/protobuf/Timestamp';
import { v1 as timeuuid, v4 as uuidv4 } from 'uuid';
import { GameActionDataResponse } from '@flutter-global/fsp-platform-proto/dist/v1.0/game-engine';
import { ExecuteEndGameMathResponse } from '@flutter-global/fsp-platform-proto/dist/v1.0/math-engine';
import 'reflect-metadata';
import { ERROR_MAPPER } from './common.constants';
import {
  CustomInternalError,
  CustomInvalidArgumentError,
  CustomNotFoundError,
  CustomUnknownError,
  ErrorTypes,
} from '@flutter-global/fsp-core-common/dist/utils/errors/grpc-error';

/**
 *
 * @returns the directory of the proto files from the core-common package.
 */
export const getProtoDirFromCommonPackage = (): string[] => {
  const gcsProtoPath = getProtoPath('v1.0', GAME_ENGINE_METADATA.name);
  const healthProtoPath = getProtoPath('v1.0', HEALTH_CHECK_METADATA.name);

  return [
    gcsProtoPath.substring(0, gcsProtoPath.lastIndexOf(`${GAME_ENGINE_METADATA.name}.proto`)),
    healthProtoPath.substring(0, healthProtoPath.lastIndexOf(`${HEALTH_CHECK_METADATA.name}.proto`)),
  ];
};

/**
 *
 * @param configService Passed automatically by NestJS to the factory function in the AppModule.
 * @returns the gRPC client options with server reflection included.
 */
export const grpcConfigFactory = async (configService: unknown): Promise<GrpcOptions> => {
  const grpcClientOptions: GrpcOptions = addReflectionToGrpcConfig({
    transport: Transport.GRPC,
    options: {
      package: [GAME_ENGINE_METADATA.package, HEALTH_CHECK_METADATA.package],
      protoPath: [getProtoPath('v1.0', GAME_ENGINE_METADATA.name), getProtoPath('v1.0', HEALTH_CHECK_METADATA.name)],
      url: (configService as ConfigService<Configuration, true>).get<EnvConfig>(ENV_CONFIG).gcsEndpoint,
      loader: {
        oneofs: true,
        keepCase: true,
        includeDirs: [...getProtoDirFromCommonPackage()],
      },
    },
  });
  return grpcClientOptions;
};

/**
 *
 * @param stateValue The value of the state as a number.
 * @returns The mapped name value of the state. e.g. 'ready' is 4.
 */
export const getGameStateName = (stateValue: number): string => {
  const unrecognized = GameState[GameState.UNRECOGNIZED];

  const foundGameState = Object.keys(GameState)
    .filter(key => isNaN(Number(key)))
    .find(key => GameState[key as keyof typeof GameState] === stateValue);

  return foundGameState ?? unrecognized;
};

/**
 * Generates a unique transaction ID using the uuidv1 function.
 * @returns A string representing the generated transaction ID.
 */
export const generateTransactionId = (): string => {
  return uuidv4();
};

export const generateCycleId = (): string => {
  return timeuuid();
};

/**
 *
 * @param logger The logger instance.
 * @param id The ID of the machine instance.
 * @param step The state to which the machine instance is moved.
 */
export const cycleStorageLogMessage = (logger: CoreLogger, context: GameContext, state: string): void => {
  // eslint-disable-next-line @typescript-eslint/no-use-before-define
  const loggingContext = buildLoggingContext(context);
  logger.debug(
    `[state::${state}] Storing the cycle data of the machine instance using the session ID '${context.round.sessionId}' and the cycle ID '${context.round.cycleId}'.`,
    loggingContext
  );
};

/**
 *
 * @param promisedValue The value to delay.
 * @param minDelayMsec The minimum delay in milliseconds.
 * @returns The delayed value.
 */
export const delayedValue = async (
  promisedValue: Promise<Observable<unknown>>,
  minDelayMsec: number
): Promise<Observable<unknown>> => {
  const startTime = Date.now();
  const result = await promisedValue;
  const responseTime = Date.now() - startTime;
  const delayMs: number = responseTime < minDelayMsec ? minDelayMsec - responseTime : 0;
  return result.pipe(delay(delayMs));
};

/**
 *
 * @param obj The object to parse.
 * @returns The parsed object.
 */
export const parseObject = <T>(obj: string | T | undefined): T => {
  return obj && typeof obj === 'string' ? JSON.parse(obj) : (obj as T);
};

/**
 *
 * @param obj The object to stringify.
 * @returns The stringified object.
 */
export const stringifyObject = (obj: string | object | undefined): string =>
  obj && typeof obj === 'string' ? obj : JSON.stringify(obj);

/**
 *
 * @param gameData The game data to validate.
 * @throws RpcException if the game data is not in the correct JSON format.
 * @returns void
 */
export function validateGameDataFormat(gameData: string): void {
  const logger = new CoreLogger();

  if (!gameData) throw new RpcException(CustomInvalidArgumentError(EMPTY_DESCRIPTION));

  try {
    JSON.parse(gameData);
  } catch (error) {
    logger.error(`Error while validating 'gameData' format`, { err: error });
    throw new RpcException(CustomInvalidArgumentError(EMPTY_DESCRIPTION));
  }
}

/**
 *
 * @param sessionId The session ID to validate.
 * @throws CustomInvalidArgumentError if the session ID is not provided.
 * @returns void
 */
export const validateSessionId = (sessionId: string | undefined): void => {
  if (!sessionId) {
    throw new RpcException(CustomInvalidArgumentError(EMPTY_DESCRIPTION));
  }
};

/**
 *
 * @param sessionId The session ID to validate.
 * @returns true if the session ID is valid, false otherwise.
 */
export const isSessionIdValid = (sessionId: string | undefined): boolean => {
  return !!sessionId?.length;
};

/**
 *
 * @returns The initial game state object that's bound to the round state object.
 */
export const prepareNewGameStateObject = (): GameStateObject => {
  return {
    fsmState: GameState.initial,
    eventId: undefined,
    cashOut: undefined,
    credits: undefined,
    buyIn: undefined,
    roundId: 0,
    type: GameEventType.GAME_SESSION_NEW_ROUND,
    mathState: undefined,
    gameConfig: undefined,
    betAmount: undefined,
    winAmount: undefined,
    isPending: undefined,
    transitionInitiator: undefined,
  };
};

/**
 *
 * @param isoString The ISO string to convert to a timestamp.
 * @returns The timestamp object.
 */
export function convertToTimestamp(isoString: string): Timestamp {
  const date = new Date(isoString);
  const seconds = Math.floor(date.getTime() / 1000).toString();
  const milliseconds = date.getMilliseconds();
  const nanos = milliseconds * 1000000; // Convert milliseconds to nanoseconds

  return {
    seconds: seconds,
    nanos: nanos,
  };
}

/**
 *
 * @param metadata The metadata object to build.
 * @param metadataProperties The properties to set on the metadata object.
 * @returns void
 */
export function buildGRPCMetadata(metadata: Metadata, metadataProperties: MetadataOptions): void {
  const metadataProps = metadataProperties as Record<string, string>;

  if (!metadataProps['brand-environment-id'] && metadataProps['environment-id']) {
    metadataProps['brand-environment-id'] = metadataProps['environment-id'];
  }

  for (const property of Object.keys(metadataProps)) {
    const propertyValue: MetadataValue = metadataProps[property] as MetadataValue;
    metadata.set(property, propertyValue);
  }
}

export const getLastTransactionalData = (round: GameSessionStateSnapshot): TransactionalData | undefined => {
  if (!round.transactionalData) return undefined;

  return round.transactionalData[round.transactionalData.length - 1];
};

/**
 *
 * @param round The round to convert to a context object.
 * @returns The round object corresponding to the context used in the state machine.
 */
export function buildInitialStateContext(
  lastRound: GameSessionStateSnapshot | undefined,
  newRound: GameStateContext
): GameStateContext {
  if (!lastRound) {
    newRound.transitionNumber = -1;
    return newRound;
  }

  const round = {
    sessionId: lastRound.sessionId,
    cycleId: lastRound.cycleId,
    wageringState: lastRound.wageringState,
    gameState: parseObject<GameStateObject>(lastRound.gameState),
    gameId: lastRound.gameId,
    gameDataFromClient: lastRound.gameDataFromClient,
    gameDataToClient: lastRound.gameDataToClient,
    transactionalData: getLastTransactionalData(lastRound),
    transitionNumber: lastRound.transitionNumber,
    cycleState: lastRound.cycleState,
    transitionInitiator: lastRound.transitionInitiator,
    createdTime: lastRound.createdTime,
    playMode: lastRound.playMode,
    wageringData: undefined,
    jackpotStateData: lastRound.jackpotStateData
      ? parseObject<JackpotStateObject>(lastRound.jackpotStateData)
      : undefined,
  };
  return round;
}

/**
 *
 * @param round The round to convert to a context object.
 * @returns The round object corresponding to the context used in the state machine.
 */
export function convertRoundStateToContext(round: GameSessionStateSnapshot | undefined): GameStateContext | undefined {
  if (!round) return undefined;
  return {
    sessionId: round.sessionId,
    cycleId: round.cycleId,
    wageringState: round.wageringState,
    gameState: parseObject<GameStateObject>(round.gameState),
    gameId: round.gameId,
    gameDataFromClient: round.gameDataFromClient,
    gameDataToClient: round.gameDataToClient,
    transactionalData: getLastTransactionalData(round),
    transitionNumber: round.transitionNumber,
    cycleState: round.cycleState,
    transitionInitiator: round.transitionInitiator,
    createdTime: round.createdTime,
    playMode: round.playMode,
    wageringData: undefined,
    jackpotStateData: round.jackpotStateData ? parseObject<JackpotStateObject>(round.jackpotStateData) : undefined,
  };
}

/**
 *
 * @param entity The entity to validate.
 * @param errorMessage The error message to throw if the entity does not exist.
 */
export const validateEntityExistence = (entity: object, errorMessage: string): void => {
  if (!Object.keys(entity).length) {
    throw new RpcException(CustomNotFoundError(errorMessage));
  }
};

/**
 *
 * @param data The data to prepare for the place bet request.
 * @returns The payload for the place bet request as PlaceBetRequest.
 */
export const preparePlaceBetPayload = (data: GameRequestWithResponsePayload): PlaceBetRequest => {
  return {
    sessionId: data.sessionId,
    betData: data.betData as WagerRequestDto,
    gameData: JSON.stringify(data),
    gameVersion: data.gameVersion,
    currencyCode: data.currencyCode,
    gameId: data.gameId,
  };
};

export const prepareStepDrawPayload = (data: GameRequestWithResponsePayload): StepDrawRequest => {
  const rawStepData = data.stepData as StepRequestDto | undefined;
  const requestedRowIndex = data.requestedRowIndex ?? rawStepData?.requestedRowIndex;
  const requestedRiskLevel = data.requestedRiskLevel ?? rawStepData?.requestedRiskLevel;

  return {
    sessionId: data.sessionId,
    stepData: {
      ...rawStepData,
      ...(requestedRowIndex !== undefined ? { requestedRowIndex } : {}),
      ...(requestedRiskLevel !== undefined ? { requestedRiskLevel } : {}),
      gameData: JSON.stringify(data),
    },
    gameData: JSON.stringify(data),
    gameVersion: data.gameVersion,
    currencyCode: data.currencyCode,
    gameId: data.gameId,
  };
};

/**
 *
 * @param rawRoundResponse The raw round response to prepare.
 * @returns The prepared round response.
 */
export const prepareRoundResponse = (
  rawRoundResponse: ClientEventResponse | GenericEventResponse | GcsErrorResponse
): GameActionDataResponse => {
  const errorResponse = rawRoundResponse as GcsErrorResponse;
  const roundResponse = rawRoundResponse as GenericEventResponse;

  if (errorResponse.error) {
    return errorResponse;
  }

  return roundResponse as GameActionDataResponse;
};

/**
 *
 * @param rawPlaceBetResponse The raw place bet response to prepare.
 * @returns The prepared place bet response.
 */
export const preparePlaceBetResponse = (
  rawPlaceBetResponse: ClientEventResponse | GenericEventResponse | GcsErrorResponse
): GameActionDataResponse => {
  const errorResponse = rawPlaceBetResponse as GcsErrorResponse;
  const placeBetResponse = rawPlaceBetResponse as GenericEventResponse;

  if (errorResponse.error) {
    return errorResponse;
  }

  if (placeBetResponse.config) {
    placeBetResponse.config = undefined;
  }

  return placeBetResponse as GameActionDataResponse;
};

/**
 *
 * @param data The data to prepare for the settle bet request.
 * @returns The payload for the settle bet request as PlaceBetRequest.
 */
export const prepareSettleBetPayload = (
  data: GameRequestWithResponsePayload
): { sessionId: string; gameDataFromClient: string } => ({
  sessionId: data.sessionId,
  gameDataFromClient: JSON.stringify(data),
});

/**
 *
 * @param rawSettleResponse The raw settle response to prepare.
 * @returns The prepared settle response.
 */
export const prepareCancelBetPayload = (data: GameRequestWithResponsePayload): { sessionId: string } => ({
  sessionId: data.sessionId,
});

/**
 *
 * @param rawCancelResponse The raw cancel response to prepare.
 * @returns The prepared cancel response.
 */
export const prepareCancelBetResponse = (
  rawCancelResponse: ClientEventResponse | GenericEventResponse | GcsErrorResponse
): CancelResponse | GcsErrorResponse => {
  const errorResponse = rawCancelResponse as GcsErrorResponse;
  const cancelBetResponse = rawCancelResponse as GenericEventResponse;

  if (errorResponse.error) {
    return errorResponse;
  }

  return {
    balance: { balance: cancelBetResponse.balance?.toString() as string },
  };
};

/**
 *
 * @param data The data to prepare for the step draw request.
 * @returns The payload for the step draw request as StepDrawRequest.
 */
export const prepareStepDrawResponse = (
  rawStepDrawResponse: ClientEventResponse | GenericEventResponse | GcsErrorResponse
): StepGameDataResponse | GcsErrorResponse => {
  const errorResponse = rawStepDrawResponse as GcsErrorResponse;
  const stepDrawResponse = rawStepDrawResponse as ClientEventResponse;

  if (errorResponse.error) {
    return errorResponse;
  }

  return {
    gameData: stepDrawResponse.gameData,
    win: stepDrawResponse.win,
    cashOut: stepDrawResponse.cashOut,
    credits: stepDrawResponse.credits,
  };
};

/**
 *
 * @param rawEndGameResponse The raw end game response to prepare.
 * @returns The prepared end game response.
 */
export const prepareEndGameResponse = (
  rawEndGameResponse: ClientEventResponse | GenericEventResponse | GcsErrorResponse
): ExecuteEndGameMathResponse | GcsErrorResponse => {
  const endGameResponse = rawEndGameResponse as GenericEventResponse;

  return parseObject<ExecuteEndGameMathResponse>(endGameResponse.gameDataToClient);
};

export const prepareInitialJackpotStateObject = (gameConfig: { [p: string]: string }): JackpotStateObject => {
  const jackpotConfig: JackpotThemeConfig = JSON.parse(gameConfig?.['jackpot'] || '{}');

  if (!jackpotConfig.themeId || !jackpotConfig.currencyExchangeRate) {
    throw new RpcException(CustomInternalError(INVALID_JACKPOT_CONFIGURATION));
  }

  return {
    themeId: jackpotConfig.themeId,
    currencyExchangeRate: jackpotConfig.currencyExchangeRate,
    winResult: [],
    shouldSettleJackpot: false,
    currencyCode: jackpotConfig.themeCurrencyCode,
  };
};

/**
 *
 * @param stateMachineService The state machine service instance.
 * @returns The game machine creator function.
 */
export const gameMachineFactory =
  (stateMachineService: StateMachineService, machineContextService: MachineContextService): GameMachineCreator =>
  (round: GameStateContext | undefined, payload: unknown): StateMachine =>
    new StateMachine(stateMachineService, machineContextService, round, payload);

/**
 *
 * @param obj The object to check for emptiness.
 * @returns true if the object is empty, false otherwise.
 */
export const objectIsEmpty = (obj: object): boolean => Object.keys(obj).length === 0;

/**
 *
 * @param value The value to check if it's a number.
 * @returns true if the value is a number, false otherwise.
 */
export const isValidNumber = (value: unknown): value is number => {
  return typeof value === 'number';
};

/**
 *
 * @param config Stringified JSON of the game's configuration.
 * @returns Object where we have a set of keys with the values always being string.
 * @todo VERY IMPORTANT - THIS MIGHT BE CHANGED IN THE FUTURE AND WE MIGHT RECEIVE
 * AN OBJECT WITH ITS PROPERTIES ALREADY KEY-VALUE:string PAIRS.
 */
export const convertGameConfiguration = (
  config: string
): {
  [key: string]: string;
} => {
  const parsedConfig = JSON.parse(config);

  for (const [key, value] of Object.entries(parsedConfig)) {
    if (typeof value !== 'object' || typeof value !== 'string') parsedConfig[key] = String(value);

    if (typeof value === 'object') parsedConfig[key] = JSON.stringify(value);
  }

  return parsedConfig;
};

export const isNestedCommonRpcException = (
  errorObject: unknown
): errorObject is { error: { code: number; message: string } } => {
  return (
    typeof errorObject === 'object' &&
    errorObject !== null &&
    'error' in errorObject &&
    typeof errorObject.error === 'object' &&
    errorObject.error !== null &&
    'code' in errorObject.error &&
    'message' in errorObject.error
  );
};

const isCustomRpcException = (errorObject: unknown): errorObject is { errorCode: number; description: string } => {
  return (
    typeof errorObject === 'object' &&
    errorObject !== null &&
    'errorCode' in errorObject &&
    'description' in errorObject
  );
};

const isNestedCustomRpcException = (
  errorObject: unknown
): errorObject is { error: { errorCode: number; description: string; errorMessage: string } } => {
  return (
    typeof errorObject === 'object' &&
    errorObject !== null &&
    'error' in errorObject &&
    typeof errorObject.error === 'object' &&
    errorObject.error !== null &&
    'errorCode' in errorObject.error &&
    'description' in errorObject.error
  );
};

const isGenericError = (errorObject: unknown): errorObject is { code: number; details: string } => {
  return typeof errorObject === 'object' && errorObject !== null && 'code' in errorObject && 'details' in errorObject;
};

const isOfTypeObjectWithProperty = (type: unknown, verifyProperty: string): unknown => {
  return type && typeof type === 'object' && verifyProperty in type;
};

const isOfTypeObject = (type: unknown): unknown => {
  return type && typeof type === 'object';
};

export const handleCatchErrorResponse = (errorObject: unknown, logger?: CoreLogger, methodName?: string): never => {
  logger?.error(`Error thrown from the '${methodName}' method.`, { err: errorObject });
  if (isNestedCommonRpcException(errorObject)) {
    throw new RpcException({ code: errorObject.error.code, message: errorObject.error.message });
  } else if (isNestedCustomRpcException(errorObject)) {
    throw new RpcException({
      errorCode: errorObject.error.errorCode,
      description: errorObject.error.description,
      errorMessage: errorObject.error.errorMessage,
    });
  } else if (isGenericError(errorObject)) {
    throw new RpcException({
      code: errorObject.code,
      message: errorObject.details || UNAVAILABLE,
    });
  }
  throw new RpcException(errorObject as object);
};

function getGrpcCodeFromHttpStatus(httpStatusCode: number, defaultGrpcCode: number = 2): number {
  const grpcCode = Object.keys(ERROR_MAPPER).find(key => ERROR_MAPPER[Number(key)] === httpStatusCode);
  return grpcCode !== undefined ? Number(grpcCode) : defaultGrpcCode;
}

export const formatRpcError = (err: unknown): { code: number; message: string } => {
  if (isNestedCustomRpcException(err)) {
    const errorData = err as { error: { errorCode: number; description: string } };
    const mapHttpToGrpcCode = getGrpcCodeFromHttpStatus(errorData.error.errorCode);

    return { code: mapHttpToGrpcCode, message: err.error.description };
  }

  return { code: 5, message: 'INTERNAL' };
};

/**
 *
 * @param errorAction String of the state's error action.
 * @param context The Machine context.
 * @param event The Machine event.
 * @param eventAction The event action object passed from the Machine.
 * @param output$ The output subject to emit the error.
 */
export const handleErrorAction = async (
  errorAction: string,
  context: GameContext,
  event: MachineEvent,
  eventAction: unknown,
  output$: Subject<GenericEventResponse | ClientEventResponse | GcsErrorResponse>,
  stateMachineService: StateMachineService
): Promise<void> => {
  const logger = new CoreLogger();
  logger.warn(`[handleErrorAction] An error occured and the machine transitioned into an error state.`, {
    context: {
      sessionId: context.round.sessionId,
      data: event.data,
      action: errorAction,
      cycleId: context.round.cycleId,
      gameId: context.round.gameId,
    },
  });

  if (isOfTypeObjectWithProperty(eventAction, 'data')) {
    const eventActionData = eventAction as { data?: unknown };

    if (context.error) {
      const description = context.error.message || BAD_ACTION;
      const errorCode = context.error.errorCode || 500;
      const errorMessage = context.error.errorMessage || ErrorTypes.Internal;
      output$.error(new RpcException({ description, errorCode, errorMessage }));
    }

    if (isOfTypeObjectWithProperty(eventActionData.data, 'data')) {
      const nestedErrorData = eventActionData.data as { data?: unknown };
      if (isOfTypeObject(nestedErrorData.data)) {
        const error = nestedErrorData.data as object;
        if (isNestedCustomRpcException(error) || isCustomRpcException(error)) {
          const payload = await stateMachineService.prepareResponse(context, event);
          output$.next(payload);
          output$.complete();
        } else if (isNestedCommonRpcException(nestedErrorData.data)) {
          output$.error(
            new RpcException({
              code: nestedErrorData.data.error.code,
              message: nestedErrorData.data.error.message,
            })
          );
        } else {
          output$.error(new RpcException(CustomUnknownError(error.toString())));
        }
      } else {
        output$.error(new RpcException(CustomInvalidArgumentError(EMPTY_DESCRIPTION)));
      }
    } else {
      output$.error(new RpcException(CustomInvalidArgumentError(EMPTY_DESCRIPTION)));
    }
  }
};

export function buildLoggingContext(context: GameContext): LoggingContext {
  const cycle: GameStateContext = context.round;

  return {
    context: {
      sessionId: cycle.sessionId,
      cycleId: cycle.cycleId,
      gameId: cycle.gameId,
      transitionNumber: cycle.transitionNumber,
      transactionalData: cycle.transactionalData,
      cycleState: cycle.cycleState,
      wageringState: cycle.wageringState,
      machineInternalState: GameState[cycle.gameState.fsmState as GameState],
      machineNumericalInternalState: cycle.gameState.fsmState,
    },
  };
}
