import { StateMachine } from '../state-machine/state-machine';
import { EndGameRequest, GameActionData } from '@flutter-global/fsp-platform-proto/dist/v1.0/game-engine';
import {
  ExecuteBetMathRequest,
  ExecuteBetMathResponse,
  GetStartupDataRequest,
  GetStartupDataResponse,
  ExecuteStepMathRequest,
  ExecuteEndGameMathResponse,
} from '@flutter-global/fsp-platform-proto/dist/v1.0/math-engine';
import {
  CycleState,
  TransactionalData,
  TransitionInitiator,
  WageringData,
  WageringState,
} from '@flutter-global/fsp-platform-proto/dist/v1.0/game-state';
import { ErrorResponse } from '@flutter-global/fsp-platform-proto/dist/v1.0/common';
import { Timestamp } from '@grpc/grpc-js/build/src/generated/google/protobuf/Timestamp';
import { GameConfiguration } from '@flutter-global/fsp-platform-proto/dist/v1.0/game-configuration';
import { WageringServiceClient, BetRequest, BetResponse } from '@flutter-global/fsp-platform-proto/dist/v1.0/wagering';
import { Metadata } from '@grpc/grpc-js';
import { Session, PlayMode } from '@flutter-global/fsp-platform-proto/dist/v1.0/game-session';
import { BehaviorSubject } from 'rxjs';
import { RecordBetResponse } from '@flutter-global/fsp-core-common/dist/interfaces/proto/v1.0/jackpot-engine';

export { Session };

export type GameSession = Session & { gameConfig?: GameConfiguration; token?: 'string' };

export interface GameStateContext {
  gameState: GameStateObject;
  sessionId: string;
  gameId: string;
  cycleId: string;
  transitionNumber: number;
  gameDataFromClient: string;
  transactionalData: TransactionalData | undefined;
  gameDataToClient: string;
  gameDataSchemaIdentifier?: string | undefined;
  wageringState: WageringState;
  createdTime: Timestamp | undefined;
  cycleState: CycleState;
  transitionInitiator: TransitionInitiator;
  playMode: PlayMode;
  wageringData: WageringData | undefined;
  jackpotStateData?: JackpotStateObject | undefined;
}

export enum GameState {
  initial = 0,
  startRound = 1,
  initMath = 2,
  balance = 3,
  ready = 4,
  placeBet = 5,
  betDraw = 6,
  stepDraw = 7,
  settleBet = 8,
  roundOver = 9,
  cancelBet = 10,
  stepError = 11,
  betError = 12,
  cancelBetError = 13,
  startError = 14,
  settleError = 15,
  endGame = 16,
  gameOver = 17,
  endGameError = 18,
  recordJackpotBet = 19,
  betPlaced = 20,
  running = 21,
  UNRECOGNIZED = -1,
}

export interface GameStateObject {
  eventId: string | undefined;
  fsmState: GameState | undefined;
  cashOut: boolean | undefined;
  credits: string | undefined;
  buyIn: boolean | undefined;
  roundId: number;
  type: string | undefined;
  mathState: string | undefined;
  gameConfig: { [key: string]: string } | undefined;
  betAmount: string | undefined;
  winAmount: string | undefined;
  isPending: boolean | undefined;
  transitionInitiator: string | undefined;
}

export interface JackpotWinResult {
  poolId: string;
  isWinner: boolean;
  winAmount?: string;
  isSettled: boolean;
}

export interface JackpotStateObject {
  themeId: string;
  currencyExchangeRate: string;
  winResult: JackpotWinResult[];
  shouldSettleJackpot: boolean;
  currencyCode: string;
  totalWinAmount?: string;
}

export enum PoolType {
  GAME = 'GAME',
  TIME = 'TIME',
  VALUE = 'VALUE',
  PLATFORM = 'PLATFORM',
}

export interface JackpotPoolData {
  poolId: string;
  poolName: string;
  poolType: PoolType;
  poolContributionRate: string;
}

export interface JackpotThemeConfig {
  enabled: boolean;
  themeId: string;
  contributionRate: string;
  themeCurrencyCode: string;
  currencyExchangeRate: string;
  pools: JackpotPoolData[];
}

// Session interfaces

export interface PlaceBetRequest extends Partial<ExecuteBetMathRequest> {
  sessionId: string;
  betData: WagerRequestDto;
  gameData: string;
  gameVersion: string;
  currencyCode: string;
  gameId: string;
}

export interface StepDrawRequest extends Partial<ExecuteStepMathRequest> {
  sessionId: string;
  stepData: StepRequestDto;
  gameData: string;
  gameVersion: string;
  currencyCode: string;
  gameId: string;
}

export interface SettleBetRequest {
  sessionId: string;
  gameDataFromClient: string;
}

export interface CancelBetRequest {
  sessionId: string;
  gameDataFromClient: string;
}

export type SettleBetResponse = PlaceBetResponse;

export interface PlaceBetResponse {
  betData: string;
  sessionId: string;
  cashOut?: boolean;
}

export interface BetDataResponse {
  win: number;
  cashOut: boolean;
  betAmount: number;
  credits: string;
  mathState: string;
  gameData: string;
}

export interface StepRequestDto {
  mathState?: string;
  gameData: string;
  requestedRowIndex?: number;
  requestedRiskLevel?: string;
}

export interface StepDrawResponse {
  gameData: string;
  mathState: string;
  win: number | undefined;
  cashOut: boolean | undefined;
}

// Math interfaces

export type ServiceResponse = BetResponse &
  GetStartupDataResponse &
  ExecuteBetMathResponse & { mathState: string; gameData: string } & RecordBetResponse;

// Machine interfaces

export interface GameContext {
  round: GameStateContext;
  error?: {
    name?: string;
    message: string;
    errorCode?: number;
    errorMessage?: string;
  };
  payload?:
    | GameActionData
    | WagerRequestDto
    | MathStepRequestDto
    | EndGameRequest
    | ExecuteBetMathRequest
    | GetStartupDataRequest
    | BetRequest;
  stored: BehaviorSubject<boolean>;
}

export interface GameEvent {
  id?: number;
  sessionId: string;
  roundId?: number;
  type: string;
  createdTime: Timestamp;
  data: {
    error: { name: string; message: string; errorCode: number };
    cashOut: boolean;
    gameData: string;
    win?: number;
  };
}

export interface GenericEventResponse {
  isPending: boolean;
  createdTime: Timestamp;
  sessionId: string;
  cashOut: boolean | undefined;
  win: number | undefined;
  credits: number | undefined;
  betAmount: number | undefined;
  config: { [key: string]: string } | undefined;
  gameData: string | undefined;
  betData: string | undefined;
  mathState: string | undefined;
  payload?: unknown;
  balance?: number;
  gameId: string;
  gameState: string;
  gameDataToClient: string;
  cycleId: string;
}

export interface ClientEventResponse {
  cashOut: boolean;
  credits: string;
  win: string;
  gameData: string;
  config?: { [key: string]: string };
}

export interface StartGameDataResponse {
  credits: number;
  gameData: string;
  config: { [key: string]: string };
}

export interface BetGameDataResponse {
  cashOut: boolean;
  credits: string;
  win: string;
  gameData: string;
}

export interface StepGameDataResponse {
  cashOut: boolean;
  credits: string;
  win: string;
  gameData: string;
}

/**
 * Temporary enum until it gets added into fsp-core-common. To be removed when available in the package.
 */
export enum GameEventType {
  CASINO_WAGER_INTENTION = 'casino::WagerIntention',
  CASINO_WAGER_EXECUTED = 'casino::WagerExecuted',
  CASINO_WAGER_FAILED = 'casino::WagerFailed',
  CASINO_ENDWAGER_INTENTION = 'casino::EndwagerIntention',
  CASINO_ENDWAGER_EXECUTED = 'casino::EndwagerExecuted',
  CASINO_ENDWAGER_FAILED = 'casino::EndwagerFailed',
  CASINO_CANCELWAGER_INTENTION = 'casino::CancelwagerIntention',
  CASINO_CANCELWAGER_EXECUTED = 'casino::CancelwagerExecuted',
  CASINO_CANCELWAGER_FAILED = 'casino::CancelwagerFailed',
  CASINO_BALANCE_ACQUIRED = 'casino::CasinoBalanceAcquired',
  CASINO_BALANCE_FAILED = 'casino::CasinoBalanceFailed',
  GAME_SESSION_NEW_ROUND = 'gameSession::NewRound',
  GAME_SESSION_OPEN_SESSION = 'gameSession::OpenSession',
  GAME_SESSION_READY_FOR_BET = 'gameSession::ReadyForBet',
  GAME_SESSION_BET_RECEIVED = 'gameSession::BetReceived',
  GAME_SESSION_STATE_TRANSITION = 'gameSession::StateTransition',
  GAME_SESSION_SUB_STATE_TRANSITION = 'gameSession::SubStateTransition',
  GAME_SESSION_ROUND_OVER = 'gameSession::RoundOver',
  PLAYER_BETTED = 'player::Betted',
  PLAYER_STEPPED = 'player::Stepped',
  PLAYER_STARTED = 'player::Started',
  MATH_BETTED = 'math::Betted',
  MATH_BET_FAILED = 'math::BetFailed',
  MATH_STEPPED = 'math::Stepped',
  MATH_STEP_FAILED = 'math::StepFailed',
  MATH_INITIALISED = 'math::Initialized',
  MATH_INITIALIZATION_FAILED = 'math::InitFailed',
  SESSION_BALANCE_UPDATE_FAILURE = 'gameSession::UpdateBalanceFailed',
  CLIENT_BALANCE_UPDATED = 'client::BalanceUpdated',
  JACKPOT_CONTRIBUTION_INTENTION = 'jackpot::ContributionIntention',
  JACKPOT_CONTRIBUTED = 'jackpot::Contributed',
}

export interface MathStepRequestDto {
  gameData: unknown;
  mathState?: unknown;
  requestedRowIndex?: number;
}

export interface MathStepResponseDto {
  gameData: unknown;
  mathState: unknown;
}

export interface ClientGameConfig {
  betConfiguration: string | undefined;
}

export interface GcsErrorResponse {
  error?: ErrorResponse | undefined;
}

export interface CustomRpcException {
  error: {
    code: number;
    message: string;
  };
}

export interface MachineEvent {
  type?: MachineEventType;
  data?:
    | ServiceResponse
    | StepDrawResponse
    | ExecuteEndGameMathResponse
    | GcsErrorResponse
    | BetResponse
    | RecordBetResponse;
}

export type MachineEventType = 'START' | 'BET' | 'START_GAME' | 'STEP' | 'CANCEL' | 'END' | 'RETRY';

export type GameMachineCreator = (
  round: GameStateContext | undefined,
  payload?:
    | WagerRequestDto
    | EndGameRequest
    | GetStartupDataRequest
    | ExecuteBetMathRequest
    | ExecuteStepMathRequest
    | SettleBetRequest
    | CancelBetRequest
) => StateMachine;

export interface GameRequestWithResponsePayload {
  action: string;
  sessionId: string;
  gameId: string;
  gameVersion: string;
  currencyCode: string;
  betData?: WagerRequestDto;
  stepData?: StepRequestDto;
  requestedRowIndex?: number;
  requestedRiskLevel?: string;
  gameData?: string; // Rename to initialiseData?
}

export enum GameEngineActionType {
  INITIALISE = 'INITIALISE',
  PLACE_BET = 'PLACE_BET',
  CANCEL_BET = 'CANCEL_BET',
  START_GAME = 'START_GAME',
  STEP = 'STEP',
  CASHOUT = 'CASHOUT',
  STEP_DRAW = 'STEP_DRAW',
  END_GAME = 'END_GAME',
  RETRY_SETTLE_BET = 'RETRY_SETTLE_BET',
  RETRY_CANCEL_BET = 'RETRY_CANCEL_BET',
}

export type WagerRequestDto = BetRequest & {
  betAmount: number;
  gameData: string;
};

export enum TransactionDescription {
  BET_PROPOSED = 'bet proposed',
  BET_PLACED = 'bet placed',
  BET_FAILED = 'bet failed',
  BET_FAILED_FUNDS = 'bet failed - insufficient funds',
  BET_FAILED_UNAUTHORIZED = 'bet failed - token not valid',
  BET_FAILED_INVALID_INPUT = 'bet failed - invalid input',
  BET_FAILED_TRANSFER = 'bet failed - transfer request failed',
  BET_FAILED_REGULATORY = 'bet failed - regulatory session error',
  SETTLEMENT_DETERMINED = 'settlement determined',
  SETTLEMENT_FULFILLED = 'settlement fulfilled',
  CANCEL_INITIATED = 'cancel initiated',
  CANCEL_COMPLETED = 'cancel completed',
}

export interface WageringSVCAndMetadata {
  wageringSVC: WageringServiceClient;
  metadata: Metadata;
}

export enum ErrorMessageGrpcCode {
  OK = 0,
  CANCELLED = 1,
  UNKNOWN = 2,
  INVALID_ARGUMENT = 3,
  DEADLINE_EXCEEDED = 4,
  NOT_FOUND = 5,
  ALREADY_EXISTS = 6,
  PERMISSION_DENIED = 7,
  RESOURCE_EXHAUSTED = 8,
  FAILED_PRECONDITION = 9,
  ABORTED = 10,
  OUT_OF_RANGE = 11,
  UNIMPLEMENTED = 12,
  INTERNAL = 13,
  UNAVAILABLE = 14,
  DATA_LOSS = 15,
  UNAUTHENTICATED = 16,
}

export interface LoggingContext {
  context: LoggingData;
}

interface LoggingData extends Partial<GameStateContext> {
  machineInternalState: string;
  machineNumericalInternalState: GameState | undefined;
}

/** Export versioned interfaces to allow import in critical files */
export {
  ExecuteBetMathRequest,
  ExecuteBetMathResponse,
  GetStartupDataRequest,
  GetStartupDataResponse,
  ExecuteStepMathRequest,
  ExecuteStepMathResponse,
  ExecuteEndGameMathRequest,
  ExecuteEndGameMathResponse,
} from '@flutter-global/fsp-platform-proto/dist/v1.0/math-engine';
export {
  BalanceRequest,
  BalanceResponse,
  BetRequest,
  BetResponse,
  SettleRequest,
  SettleResponse,
  CancelRequest,
  CancelResponse,
} from '@flutter-global/fsp-platform-proto/dist/v1.0/wagering';
export {
  TransactionalData,
  TransactionType,
  WageringState,
} from '@flutter-global/fsp-platform-proto/dist/v1.0/game-state';
