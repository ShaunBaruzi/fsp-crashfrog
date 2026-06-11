// Custom errors

export const SESSION_ID_REQUIRED = 'A session id needs to be provided';
export const FAILED_BALANCE_CASINO_CALL = "Failed to call casino's 'balance' method";
export const FAILED_WAGER_CASINO_CALL = "Failed to call casino's 'wager' method";
export const FAILED_CANCEL_CASINO_CALL = "Failed to call casino's 'cancel' method";
export const FAILED_END_WAGER_CASINO_CALL = "Failed to call casino's 'endWager' method";
export const FAILED_BET_MATH_CALL = "Failed to call math's 'bet' method";
export const FAILED_BET = 'Failed bet action. Bet has been canceled';
export const INVALID_BET_AMOUNT = 'Invalid bet amount';
export const BAD_ACTION = 'Something went wrong. Try again with a different action';
export const INCOMPLETE_ROUND_DATA = 'The round data used to generate a new round is incomplete';
export const INVALID_INPUT_MESSAGE = 'Invalid input message';
export const CANCEL_BET_SUCCESS = 'An error occurred while placing your bet. No credits were taken from your wallet.';
export const NO_ROUND = 'No round initialised for this game session';
export const CONFIG_FETCH_FAILED = 'Failed to retrieve game configuration';
export const EMPTY_DESCRIPTION = '';
export const INVALID_JACKPOT_CONFIGURATION = 'Invalid jackpot configuration';

// Predefined errors

export const OK = 'The operation was successful';
export const CANCELLED = 'The client closed the request before the server completed it';
export const UNKNOWN = 'Unknown error ocurred on the server';
export const INVALID_INPUT_ERROR = 'Client specified an invalid argument';
export const DEADLINE_EXCEEDED = 'Deadline for the operation exceeded on the server';
export const NOT_FOUND = 'Specified resource was not found';
export const ALREADY_EXISTS = 'Resource that a client tried to create already exists';
export const PERMISSION_DENIED = 'Client does not have permission to execute specified operation';
export const RESOURCE_EXHAUSTED = 'Resource has been exhausted';
export const FAILED_PRECONDITION =
  'Operation was rejected because the system is not in a state required for the operation';
export const ABORTED = 'Operation was aborted';
export const OUT_OF_RANGE = 'Operation was attempted past the valid range';
export const UNIMPLEMENTED = 'Operation was not implemented or not supported/enabled';
export const INTERNAL = 'Internal error occured on the server';
export const UNAVAILABLE = 'Service is currently unavailable';
export const DATA_LOSS = 'Unrecoverable data loss or corruption occured';
export const UNAUTHENTICATED = 'Unauthorized';

export const GRPC_JS_LIBRARY_ERROR_MESSAGES = [
  'Call cancelled',
  'Bandwidth exhausted or memory limit exceeded',
  'Protocol not secure enough',
  'Stream refused by server',
  'Received RST_STREAM with code',
];
