import {
  BetGameDataResponse,
  CancelBetRequest,
  ClientEventResponse,
  GameEngineActionType,
  GameRequestWithResponsePayload,
  GameSession,
  GameStateContext,
  GameStateObject,
  GcsErrorResponse,
  JackpotStateObject,
  MachineEventType,
  PlaceBetRequest,
  PlaceBetResponse,
  SettleBetRequest,
  StepGameDataResponse,
} from '../interface/interface';
import { Metadata } from '@grpc/grpc-js';
import { EndGameRequest, GameActionData } from '@flutter-global/fsp-platform-proto/dist/v1.0/game-engine';
import { stringifyObject } from './helper-functions';
import {
  BalanceRequest,
  BalanceResponse,
  BetRequest,
  BetResponse,
  CancelResponse,
  SettleResponse,
} from '@flutter-global/fsp-platform-proto/dist/v1.0/wagering';
import { of } from 'rxjs';
import { RpcException } from '@nestjs/microservices';
import {
  FAILED_BALANCE_CASINO_CALL,
  FAILED_CANCEL_CASINO_CALL,
  FAILED_END_WAGER_CASINO_CALL,
  FAILED_WAGER_CASINO_CALL,
} from '../exception/grpc-exception.constants';
import {
  CycleState,
  GameSessionStateSnapshot,
  GameSessionStateUpdate,
  TransactionalData,
  TransactionType,
  TransitionInitiator,
  WageringData,
  WageringState,
} from '@flutter-global/fsp-platform-proto/dist/v1.0/game-state';
import {
  ExecuteBetMathRequest,
  ExecuteBetMathResponse,
  ExecuteEndGameMathRequest,
  ExecuteEndGameMathResponse,
  ExecuteStepMathRequest,
  ExecuteStepMathResponse,
  GetStartupDataRequest,
} from '@flutter-global/fsp-platform-proto/dist/v1.0/math-engine';
import { ErrorTypes } from '@flutter-global/fsp-core-common/dist/utils/errors/grpc-error';
import { GameConfiguration } from '@flutter-global/fsp-platform-proto/dist/v1.0/game-configuration';
import {
  CreateSessionRequest,
  PlayMode,
  SessionResponse,
} from '@flutter-global/fsp-platform-proto/dist/v1.0/game-session';
import { transformISODateToTimestamp } from '@flutter-global/fsp-core-common';
import { RecordBetResponse } from '@flutter-global/fsp-core-common/dist/interfaces/proto/v1.0/jackpot-engine';

export const mockGameConfiguration: GameConfiguration = {
  gameId: 'c8e17a7a-fcba-4c5b-98fa-c2b7a49f7cec',
  sessionId: '4dbda6b3715242b65739b657058348019bcf92d7',
  configurationData: JSON.stringify({
    brand: 'FanDuel',
    license: 'US',
    version: '3.0.1',
    gameUIOptions: '{"cheats":true,"secure":false,"supportedCultures":[{"cultureCode":"en-us","name":"english"}]}',
    historyUIOptions: '{"name":"history"}',
    traits: "['metamorphic']",
    betConfiguration: JSON.stringify({
      list: [],
      min: 0,
      max: 100,
      step: 1,
      default: 10,
      type: 'list',
    }),
    mathsConfig: JSON.stringify({
      host: '127.0.0.1:5555',
    }),
  }),
};

export const mockStartUpDataRequest: GetStartupDataRequest = {
  mathState: '{}',
  gameData: '{}',
  configuration: {
    ...JSON.parse(mockGameConfiguration.configurationData),
    betConfiguration: 'metamorphic',
    traits: 'metamorphic',
    mathsConfig: '{}',
  },
};

export const mockSession: GameSession = {
  sessionId: '',
  gameId: 'c8e17a7a-fcba-4c5b-98fa-c2b7a49f7cec',
  playerId: '0',
  gameConfig: mockGameConfiguration,
  launchToken: '',
  operatorContext: '',
  operatorContextExpiry: transformISODateToTimestamp(''),
  gameVersion: '1.0.0',
  gamePackageId: '',
  operationId: '',
  licencingAuthorityId: '',
  brandId: '',
  brandEnvironmentId: '',
  currencyCode: '',
  locale: '',
  playMode: PlayMode.PlayModeReal,
  sessionCreated: transformISODateToTimestamp(''),
};

export const mockSessionRequest: CreateSessionRequest = {
  session: mockSession,
};

export const mockGameRequestData: GameRequestWithResponsePayload = {
  action: GameEngineActionType.INITIALISE,
  sessionId: 'sessionId',
  gameId: 'gameId',
  gameVersion: '1',
  currencyCode: 'USD',
};

export const mockGameStateNested = {
  eventId: 'randomEventId',
  fsmState: 0,
  cashOut: false,
  credits: 0,
  buyIn: false,
  roundId: 1,
  type: 'randomType',
  mathState: '{}',
  gameConfig: mockGameConfiguration as unknown as GameConfiguration,
  betAmount: 25,
  winAmount: 25,
};

export const mockClientEventResponse: ClientEventResponse = {
  cashOut: false,
  credits: '0',
  win: '0',
  gameData: '{}',
  config: {},
};

export const mockGcsErrorResponse: GcsErrorResponse = {
  error: {
    errorCode: 500,
    errorPayload: {},
    description: 'Mocked GCS error response from startRound observable',
    errorMessage: ErrorTypes.Internal,
  },
};

export const mockClientBetResponse: BetGameDataResponse = {
  cashOut: false,
  credits: '0',
  win: '0',
  gameData: '{}',
};

export const mockClientStepResponse: StepGameDataResponse = {
  cashOut: false,
  credits: '0',
  win: '0',
  gameData: '{}',
};

export const mockWageringData: WageringData = {
  amountAccrued: '25',
  amountToSettle: '25',
  increaseToAmountAccrued: '25',
};

export const mockGameStateResponse = {
  gameState: {
    sessionId: '4dbda6b3715242b65739b657058348019bcf92d7',
    wageringState: WageringState.Open,
    cycleId: '97d7de95-909a-456c-abab-d768cddcec4a',
    gameState: JSON.stringify(mockGameStateNested),
    gameId: 'c29e06fb-8f8a-4994-b262-c75857445a70',
    gameDataFromClient:
      '{"action":"PLACE_BET","betData":{"amount":25,"gameData":"{\\"isHighGuess\\": true }"},"sessionId":"4dbda6b3715242b65739b657058348019bcf92d7"}',
    gameDataToClient:
      '{"action":"INITIALISE","sessionId":"randomSessionId","playerId":"playerId","gameId":"gameId","id":0,"roundId":1,"gameData":"","gameDataFromClient":"{}","mathState":"{}","fsmState":0,"createdTime":"2024-04-16T10:55:43.832Z","cashOut":false,"isPending":false}',
    transactionalData: [
      {
        transactionId: '1ddc0e67-2081-4299-91e7-7d609799a0e1',
        amount: '25',
        transactionType: TransactionType.Bet,
        transactionDescription: 'Bet',
        isFinalTransaction: false,
        declinedAt: undefined,
        transactedAt: {
          seconds: '123',
          nanos: 123,
        },
      },
    ],
    transitionNumber: -1,
    cycleState: CycleState.CycleOpen,
    transitionInitiator: TransitionInitiator.Player,
    createdTime: {
      seconds: '123',
      nanos: 123,
    },
    playMode: PlayMode.PlayModeDemo,
    wageringData: mockWageringData,
  },
};

export const mockBetTransactionalData: TransactionalData = {
  transactionId: '1ddc0e67-2081-4299-91e7-7d609799a0e1',
  amount: '25',
  transactionType: TransactionType.Bet,
  transactionDescription: 'Bet',
  isFinalTransaction: false,
  declinedAt: undefined,
  transactedAt: {
    seconds: '123',
    nanos: 123,
  },
};

export const mockSettleTransactionalData: TransactionalData = {
  transactionId: '1ddc0e67-2081-4299-91e7-7d609799a0e1',
  amount: '25',
  transactionType: TransactionType.Bet,
  transactionDescription: 'Bet',
  isFinalTransaction: false,
  declinedAt: undefined,
  transactedAt: {
    seconds: '123',
    nanos: 123,
  },
};

export const mockCancelTransactionalData: TransactionalData = {
  transactionId: '1ddc0e67-2081-4299-91e7-7d609799a0e1',
  amount: '25',
  transactionType: TransactionType.Bet,
  transactionDescription: 'Bet',
  isFinalTransaction: false,
  declinedAt: undefined,
  transactedAt: {
    seconds: '123',
    nanos: 123,
  },
};

export const mockGameStateContextGameEngine: GameStateContext = {
  wageringState: WageringState.Open,
  sessionId: '4dbda6b3715242b65739b657058348019bcf92d7',
  cycleId: '97d7de95-909a-456c-abab-d768cddcec4a',
  gameState: JSON.stringify(mockGameStateNested) as unknown as GameStateObject,
  gameId: 'c29e06fb-8f8a-4994-b262-c75857445a70',
  gameDataFromClient:
    '{"action":"PLACE_BET","betData":{"amount":25,"gameData":"{\\"isHighGuess\\": true }"},"sessionId":"4dbda6b3715242b65739b657058348019bcf92d7"}',
  gameDataToClient:
    '{"action":"INITIALISE","sessionId":"randomSessionId","playerId":"playerId","gameId":"gameId","id":0,"roundId":1,"gameData":"","gameDataFromClient":"{}","mathState":"{}","fsmState":0,"createdTime":"2024-04-16T10:55:43.832Z","cashOut":false,"isPending":false}',
  transactionalData: mockBetTransactionalData,
  transitionNumber: 6,
  cycleState: CycleState.CycleOpen,
  transitionInitiator: TransitionInitiator.Player,
  createdTime: {
    seconds: '123',
    nanos: 123,
  },
  playMode: PlayMode.PlayModeDemo,
  wageringData: mockWageringData,
  jackpotStateData: undefined,
};

export const mockGameStateContext: GameStateContext = {
  wageringState: WageringState.Open,
  sessionId: '4dbda6b3715242b65739b657058348019bcf92d7',
  cycleId: '97d7de95-909a-456c-abab-d768cddcec4a',
  gameState: mockGameStateNested as unknown as GameStateObject,
  gameId: 'c29e06fb-8f8a-4994-b262-c75857445a70',
  gameDataFromClient:
    '{"action":"PLACE_BET","betData":{"amount":25,"gameData":"{\\"isHighGuess\\": true }"},"sessionId":"4dbda6b3715242b65739b657058348019bcf92d7"}',
  gameDataToClient:
    '{"action":"INITIALISE","sessionId":"randomSessionId","playerId":"playerId","gameId":"gameId","id":0,"roundId":1,"gameData":"","gameDataFromClient":"{}","mathState":"{}","fsmState":0,"createdTime":"2024-04-16T10:55:43.832Z","cashOut":false,"isPending":false}',
  transactionalData: mockBetTransactionalData,
  transitionNumber: 0,
  cycleState: CycleState.CycleOpen,
  transitionInitiator: TransitionInitiator.Player,
  createdTime: {
    seconds: '123',
    nanos: 123,
  },
  playMode: PlayMode.PlayModeDemo,
  wageringData: mockWageringData,
  jackpotStateData: undefined,
};

export const mockJackpotConfig = { themeId: 'theme1', currencyExchangeRate: '1.5', themeCurrencyCode: 'USD' };

export const mockJackpotStateData: JackpotStateObject = {
  themeId: 'theme-1',
  shouldSettleJackpot: true,
  currencyCode: mockJackpotConfig.themeCurrencyCode,
  currencyExchangeRate: mockJackpotConfig.currencyExchangeRate,
  winResult: [
    { poolId: 'pool-1', isWinner: true, winAmount: '500', isSettled: false },
    { poolId: 'pool-2', isWinner: true, winAmount: '200', isSettled: false },
  ],
};

export const mockGameSessionStateSnapshot: GameSessionStateSnapshot = {
  sessionId: 'randomSessionId',
  gameId: 'randomGameId',
  wageringState: WageringState.Open,
  cycleState: CycleState.CycleOpen,
  transitionInitiator: TransitionInitiator.Player,
  gameState: JSON.stringify({
    declinedAt: undefined,
    eventId: 'randomEventId',
    fsmState: 0,
    cashOut: false,
    credits: 0,
    buyIn: false,
    roundId: 1,
    type: 'randomType',
    mathState: '{}',
    gameConfig: {
      bet: {
        list: [],
        min: 0,
        max: 100,
        step: 1,
        default: 10,
        type: 'list',
      },
      mathConfig: {
        protocol: 'grpc',
        endpoint: 'localhost',
        api: {
          bet: 'string',
          step: 'string',
          start: 'string',
        },
      },
    },
  }),
  cycleId: 'randomcycleId',
  gameDataToClient: '{}',
  gameDataFromClient: '{}',
  transactionalData: [mockBetTransactionalData],
  transitionNumber: 0,
  createdTime: {
    seconds: '123',
    nanos: 123,
  },
  playMode: PlayMode.PlayModeDemo,
  jackpotStateData: JSON.stringify(mockJackpotStateData),
};

export const mockGameSessionStateUpdate: GameSessionStateUpdate = {
  sessionId: 'randomSessionId',
  gameId: 'randomGameId',
  cycleId: 'randomcycleId',
  wageringState: WageringState.Open,
  transitionNumber: 0,
  cycleState: CycleState.CycleOpen,
  transitionInitiator: TransitionInitiator.Player,
  gameDataFromClient: '{}',
  gameState: JSON.stringify({
    eventId: 'randomEventId',
    fsmState: '0',
  }),
  gameDataToClient: '{}',
  transactionalData: mockBetTransactionalData,
  playMode: PlayMode.PlayModeDemo,
  jackpotStateData: JSON.stringify(mockJackpotStateData),
};

export const mockStoreGameSessionStateRequest = {
  gameSessionState: mockGameSessionStateSnapshot,
};

export const mockBalance: BalanceResponse = {
  balance: {
    balance: '2',
  },
};

export const mockWager: BetResponse = {
  balance: {
    balance: '2',
  },
};

export const mockSettle: SettleResponse = {
  balance: {
    balance: '2',
  },
};

export const mockGameActionData = (
  actionType: GameEngineActionType,
  payload?: GameRequestWithResponsePayload
): GameActionData => {
  const usedPayload = payload ?? {
    action: actionType,
    playerId: 'playerId',
  };

  return {
    gameId: 'gameId',
    sessionId: 'sessionId',
    gameData: stringifyObject(usedPayload),
    gameVersion: '1.0',
    currencyCode: 'USD',
  };
};

export const mockGameRequestWithResponsePayload = (
  actionType: GameEngineActionType
): GameRequestWithResponsePayload => ({
  action: actionType,
  sessionId: 'sessionId',
  gameId: 'gameId',
  gameVersion: '1',
  currencyCode: 'USD',
});

export const mockWagerRequest = {
  amount: '10',
  gameId: '123',
  roundId: '1',
  transactionId: 'xoz-123-bb-1',
  betAmount: 10,
  gamePhaseId: 'phase123',
  timestamp: Date.now(),
  txId: 'tx123',
  gameData: '{"isHighGuess": true, "number": 5, "betAmount": 10}',
  isBonusBet: false,
  cycleId: '123',
};

export const mockPlaceBetData: PlaceBetRequest = {
  sessionId: 'sessionId',
  betData: mockWagerRequest,
  gameData: '{}',
  gameVersion: '1.0.0',
  currencyCode: 'EUR',
  gameId: 'gameId',
};

export const mockSettleBetData: SettleBetRequest = {
  sessionId: 'sessionId',
  gameDataFromClient: '{}',
};

export const mockCancelBetData: CancelBetRequest = {
  sessionId: 'sessionId',
  gameDataFromClient: '{}',
};

export const mockWagerApiResponse = {
  inPhaseSeqNumber: 0,
  realBonusWin: 0,
  sessionBalance: {
    balance: 2,
    bonusBalance: 0,
    playerId: 0,
  },
};

export const mockPlaceBetRequest: ExecuteBetMathRequest = { mathState: '{}', gameData: '{}', buyIn: false, bet: 10 };

export const mockStepRequest: ExecuteStepMathRequest = { mathState: '{}', gameData: '{}' };

export const mockExecuteEndGameMathRequest: ExecuteEndGameMathRequest = { mathState: '{}' };

export const mockPlaceBetResponse: PlaceBetResponse = {
  sessionId: 'sessionId',
  betData: stringifyObject({
    betAmount: 2,
    gamePhaseId: 'gamePhaseId',
    timestamp: 1234,
    txId: 'txId',
  }),
};

export const mockPlaceBetDataResponse = {
  inPhaseSeqNumber: 0,
  realBonusWin: 0,
  sessionBalance: {
    balance: 10000,
    bonusBalance: 0,
    playerId: 0,
  },
};

const validGameData = stringifyObject({
  win: 300,
  cashOut: true,
  mathState: '{}',
  sessionBalance: {
    balance: 1000,
    bonusBalance: 1000,
    playerId: 12,
  },
});

export const mockStepDrawDataResponse = {
  gameData: validGameData,
  win: 300,
  cashOut: true,
  credits: 1000,
};

export const mockEndGameResponse: ExecuteEndGameMathResponse = {
  win: 300,
  gameData: '{}',
  mathState: '{}',
};

export const mockEndGameRequest: ExecuteEndGameMathRequest = {
  mathState: '{}',
};

export const mockEngineEndGameRequest: EndGameRequest = {
  gameVersion: '1.0.0',
  gameId: '6254fd58-e70b-47b7-8c65-2c8a00b99540',
  sessionId: '77056770-8242-11ef-af95-2f011a2ead6b',
  currencyCode: 'EUR',
};

export const mockContext = {
  session: {
    sessionId: '4dbda6b3715242b65739b657058348019bcf92d7',
    gameId: 'myslot',
    casinoId: 'demo',
    realMoney: false,
    remoteSessionId: 'M532520185738CJR',
    remoteToken: 'remoteToken',
    regulatorSessionId: 'M532520185738CJR',
    regulatorTicket: 'N53252010CEEFAHE',
    currency: '',
    lang: '',
    playerId: '0',
    createdTime: '123512352',
    valid: true,
    funBonus: true,
  },
  round: {
    sessionId: '4dbda6b3715242b65739b657058348019bcf92d7',
    cycleId: '97d7de95-909a-456c-abab-d768cddcec4a',
    gameState: {
      fsmState: 0,
      roundId: 6,
      type: 'casino::WagerExecuted',
      mathState: '{"number":"10"}',
      credits: 3800,
      winAmount: 100,
      betAmount: '10',
    },
    gameId: 'c29e06fb-8f8a-4994-b262-c75857445a70',
    playerId: undefined,
    gameDataFromClient:
      '{"action":"PLACE_BET","betData":{"amount":25,"gameData":"{\\"isHighGuess\\": true }"},"sessionId":"4dbda6b3715242b65739b657058348019bcf92d7"}',
    gameDataToClient: '{}',
    transactionalData: {
      transactionId: '1ddc0e67-2081-4299-91e7-7d609799a0e1',
      amount: '25',
      transactionOpen: true,
      settleAmount: 0,
      isBonusTransaction: false,
      isFinalTransaction: false,
    },
    transitionNumber: 6,
    createdTime: '2024-04-16T10:49:05.874Z',
  },
  payload: {
    amount: 5,
  },
};

export const mockContextWithJackpot = {
  ...mockContext,
  payload: { amount: 100 },
  round: {
    ...mockContext.round,
    gameState: {
      ...mockContext.round.gameState,
      gameConfig: {
        jackpot: JSON.stringify({
          contributionRate: 10,
          pools: [
            { poolName: 'mini', poolId: 'pool-1', poolContributionRate: 50 },
            { poolName: 'major', poolId: 'pool-2', poolContributionRate: 50 },
          ],
        }),
      },
    },
  },
};

export const mockContextWithJackpotWin = {
  ...mockContextWithJackpot,
  round: {
    ...mockContextWithJackpot.round,
    transactionalData: {
      ...mockContextWithJackpot.round.transactionalData,
      isFinalTransaction: true,
    },
    jackpotStateData: structuredClone(mockJackpotStateData),
  },
};

export const mockContextWithJackpotNoWin = {
  ...mockContextWithJackpot,
  round: {
    ...mockContextWithJackpot.round,
    jackpotStateData: {
      themeId: 'theme-1',
      shouldSettleJackpot: false,
      winResult: [],
    },
  },
};

export const mockContextWithInvalidJackpotWin = {
  ...mockContextWithJackpot,
  round: {
    ...mockContextWithJackpot.round,
    transactionalData: {
      ...mockContextWithJackpot.round.transactionalData,
      isFinalTransaction: true,
    },
    jackpotStateData: {
      themeId: 'theme-1',
      shouldSettleJackpot: true,
      winResult: [{ poolId: 'pool-1', isWinner: true, winAmount: null }],
    },
  },
};

export const mockContextWithJackpotWinMidCycle = {
  ...mockContextWithJackpot,
  round: {
    ...mockContextWithJackpot.round,
    transactionalData: {
      ...mockContextWithJackpot.round.transactionalData,
      isFinalTransaction: false,
    },
    jackpotStateData: mockJackpotStateData,
  },
};

export const mockContextWithJackpotAlreadySettled = {
  ...mockContextWithJackpot,
  round: {
    ...mockContextWithJackpot.round,
    transactionalData: {
      ...mockContextWithJackpot.round.transactionalData,
      isFinalTransaction: true,
    },
    jackpotStateData: {
      themeId: 'theme-1',
      shouldSettleJackpot: false,
      winResult: [
        { poolId: 'pool-1', isWinner: true, winAmount: 500, isSettled: true },
        { poolId: 'pool-2', isWinner: true, winAmount: 300, isSettled: false },
      ],
    },
  },
};

export const mockContextWithJackpotFinalNoSettle = {
  ...mockContextWithJackpot,
  round: {
    ...mockContextWithJackpot.round,
    transactionalData: {
      ...mockContextWithJackpot.round.transactionalData,
      isFinalTransaction: true,
    },
    jackpotStateData: {
      themeId: 'theme-1',
      shouldSettleJackpot: false,
      winResult: [],
    },
  },
};

export const mockSessionResponse: SessionResponse = {
  session: {
    sessionId: '77056770-8242-11ef-af95-2f011a2ead6b',
    launchToken: 'launchToken',
    operatorContext: 'operatorContext',
    operatorContextExpiry: {
      seconds: '3355426287',
      nanos: 1953336916,
    },
    gameId: '6254fd58-e70b-47b7-8c65-2c8a00b99540',
    brandId: '324bd30e-9558-438a-a660-d8af58229978',
    operationId: '276c2999-bf3a-4532-9266-e554a081e18f',
    licencingAuthorityId: 'b89875b2-3b3b-4e55-a84a-ba49e91b395f',
    playerId: 'player1',
    brandEnvironmentId: '34d392d0-31ee-456e-b491-20c6d9203371',
    currencyCode: 'EUR',
    locale: 'ital',
    playMode: PlayMode.PlayModeReal,
    sessionCreated: {
      seconds: '3355426287',
      nanos: 1953336916,
    },
    gameVersion: '3.0.1',
    gamePackageId: 'ff94a192d0-31ee-456e-b491-20c6d9203371',
  },
};

export const mockMachineEvent = {
  type: 'endGame' as MachineEventType,
  data: {
    code: 13,
    details: "There's an error in the communication between GCS and RNG.",
    metadata: Metadata,
    cashOut: true,
    mathState: '{}',
    balance: {
      balance: '100',
    },
    win: '20',
    gameData: {
      cashOut: true,
    },
  },
  toString: jest.fn(),
};

export const mockAction = {
  _event: {
    name: 'error.platform.a6aba5ea-da71-48bf-99f3-07d1f0907729.initMath:invocation[0]',
    data: {
      type: 'error.platform.a6aba5ea-da71-48bf-99f3-07d1f0907729.initMath:invocation[0]',
      data: {},
    },
    $$type: 'scxml',
    type: 'external',
    origin: 'a6aba5ea-da71-48bf-99f3-07d1f0907729.initMath:invocation[0]',
  },
};

export const mockStartUpDataResponse: GetStartupDataRequest = {
  gameData: '{}',
  mathState: '{}',
  configuration: {
    betConfiguration: 'metamorphic',
  },
};

export const mockExecuteBetMathResponse: ExecuteBetMathResponse = {
  gameData: '{}',
  mathState: '{}',
  win: 300,
  cashOut: true,
};

export const mockExecuteStepMathResponse: ExecuteStepMathResponse = {
  gameData: '{}',
  mathState: '{}',
  win: 300,
  cashOut: true,
};

export const metadataStorageMock: { metadataProperties: Record<string, string> } = {
  metadataProperties: {
    operatorContext: 'someMetadataValue',
    _operatorContext: 'someMetadataValue',
    'play-mode': PlayMode.PlayModeReal.toString(),
  },
};

export const mockBalanceRequest: BalanceRequest = {
  gameId: 'myslot',
};

export const mockBalanceResponse: BalanceResponse = {
  balance: {
    balance: '1500',
  },
};

export const mockWageringUnauthorizedResponse = {
  error: {
    errorCode: 401,
    description: 'Token provided not valid',
    errorPayload: {},
  },
};

export const mockBetRequest: BetRequest = {
  gameId: 'myslot',
  transactionId: 'x-1234-bxcv',
  amount: '150',
  cycleId: '123',
};

export const mockBetResponse: BetResponse = {
  balance: {
    balance: '1500',
  },
};

export const mockSettleResponse: SettleResponse = {
  balance: {
    balance: '2500',
  },
};

export const mockCancelResponse: CancelResponse = {
  balance: {
    balance: '1275',
  },
};

export const mockMetadataProperties = {
  operatorContext: 'jwt',
  sessionId: 'seshId123',
  traceId: '00-ab87edf1-ffa287bc89eff-01',
};

export const mockFailBalanceMessage = "Failed to call casino's 'balance' method.";
export const mockFailBetMessage = 'Failed to call the wager method.';
export const mockFailSettleMessage = 'Failed to call the settle method.';
export const mockFailCancelMessage = 'Failed to call the cancel method.';

export const wageringServiceClientMock = {
  balance: jest.fn().mockReturnValue(of(mockBalanceResponse)),
  bet: jest.fn().mockReturnValue(of(mockBetResponse)),
  settle: jest.fn().mockReturnValue(of(mockSettleResponse)),
  cancel: jest.fn().mockReturnValue(of(mockCancelResponse)),
};

export const wageringServiceClientUnauthorizedMock = {
  balance: jest.fn().mockReturnValue(of(mockWageringUnauthorizedResponse)),
  bet: jest.fn().mockReturnValue(of(mockWageringUnauthorizedResponse)),
  settle: jest.fn().mockReturnValue(of(mockWageringUnauthorizedResponse)),
  cancel: jest.fn().mockReturnValue(of(mockWageringUnauthorizedResponse)),
};

export const wageringServiceClientMockError = {
  balance: jest.fn().mockImplementation(() => {
    throw new RpcException(FAILED_BALANCE_CASINO_CALL);
  }),
  bet: jest.fn().mockImplementation(() => {
    throw new RpcException(FAILED_WAGER_CASINO_CALL);
  }),
  settle: jest.fn().mockImplementation(() => {
    throw new RpcException(FAILED_END_WAGER_CASINO_CALL);
  }),
  cancel: jest.fn().mockImplementation(() => {
    throw new RpcException(FAILED_CANCEL_CASINO_CALL);
  }),
};

export const mockSettleBetEvent = {
  type: 'done.invoke.sessionId.action:invocation[0]',
  data: {
    ...mockStepDrawDataResponse,
  },
  toString: jest.fn(),
};

export const mockHealthResponse = {
  gcs: { healthy: true, message: 'GameControllerService is running.' },
  state: { healthy: true, message: 'GameStateService is running.' },
  session: { healthy: true, message: 'GameSessionManagementService is running.' },
  math: { healthy: true, message: 'MathEngine is running.' },
};

export const mockGcsEndpoint = '0.0.0.0:5555';
export const mockStateEndpoint = '0.0.0.0:3022';
export const mockSessionEndpoint = '0.0.0.0:3020';
export const mockMathEngineEndpoint = '0.0.0.0:3012';
export const wageringEndpointMock = '0.0.0.0:3050';
export const mockJackpotEngineEndpoint = '0.0.0.0:3060';

export const mockStepDrawDataRequest = {
  sessionId: '123',
  gameData: stringifyObject({
    win: 300,
    cashOut: true,
    mathState: '{}',
    sessionBalance: {
      balance: 1000,
      bonusBalance: 1000,
      playerId: 12,
    },
  }),
  stepData: { mathState: '{}', gameData: '{}' },
  gameVersion: '1.0.0',
  gameId: '6254fd58-e70b-47b7-8c65-2c8a00b99540',
  currencyCode: 'EUR',
};

export class MockClsService {
  private store = new Map();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  get(key: string): any {
    return this.store.get(key);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  set(key: string, value: any): void {
    this.store.set(key, value);
  }
}

export function mockLoggerEnvVariables(): void {
  process.env['ENV'] = 'test';
  process.env['PRETTY_PRINT'] = 'false';
  process.env['LOG_LEVEL'] = 'info';
  process.env['SERVICE_NAME'] = 'gcs';
  process.env['IS_JACKPOT_GAME'] = 'true';
  process.env['JACKPOT_ENGINE_ENDPOINT'] = 'jkp-engine';
}

export const mockRecordBetSuccessResponse: RecordBetResponse = {
  success: {
    betId: 'betId',
    result: [],
    createdAt: 'date',
  },
};
