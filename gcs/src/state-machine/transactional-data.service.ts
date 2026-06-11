import { Injectable } from '@nestjs/common';
import { transformISODateToTimestamp } from '@flutter-global/fsp-core-common';
import { generateTransactionId } from '../utils/helper-functions';
import {
  GameContext,
  GcsErrorResponse,
  MachineEvent,
  TransactionDescription,
  WagerRequestDto,
  TransactionalData,
  TransactionType,
  WageringState,
  BetRequest,
} from '../interface/interface';
import { INTERNAL } from 'src/exception/grpc-exception.constants';
import { CustomInternalError } from '@flutter-global/fsp-core-common/dist/utils/errors/grpc-error';
import { RpcException } from '@nestjs/microservices';

@Injectable()
export class TransactionalDataService {
  private isFinalCrashFrogSettlement(context: GameContext): boolean {
    const gameDataToClient = context.round.gameDataToClient;

    if (!gameDataToClient) {
      return false;
    }

    try {
      const parsedGameData = JSON.parse(gameDataToClient) as { kind?: string };
      return ['cashout', 'crash', 'maxWin'].includes(parsedGameData.kind || '');
    } catch {
      return false;
    }
  }

  private updateTransactionalData = (
    context: GameContext,
    transactionType: TransactionType,
    transactionDescription: TransactionDescription,
    amount?: string | number,
    isFinalTransaction: boolean = false,
    refreshTransactionId: boolean = false,
    recordTransactionTime: boolean = true,
    recordDeclinedAt: boolean = false
  ): void => {
    let transactionId = undefined;
    const { round } = context;

    const transactionalData = round.transactionalData;

    if (transactionalData) {
      transactionId = transactionalData.transactionId;
    }

    if (refreshTransactionId) {
      transactionId = generateTransactionId();
    }

    const newTransactionData = {
      ...transactionalData,
      amount,
      transactionType,
      transactionDescription,
      isFinalTransaction,
      transactedAt: recordTransactionTime ? transformISODateToTimestamp(new Date().toISOString()) : null,
      declinedAt: recordDeclinedAt ? transformISODateToTimestamp(new Date().toISOString()) : null,
      transactionId,
    } as TransactionalData;

    context.round.transactionalData = { ...newTransactionData };
  };

  updateWageringData = (
    context: GameContext,
    amountToSettle: string,
    amountAccrued: string,
    increaseToAmountAccrued: string
  ): void => {
    const wageringData = {
      amountToSettle,
      amountAccrued,
      increaseToAmountAccrued,
    };

    context.round.wageringData = { ...wageringData };
  };

  updateBetIntentTransactionalData = (context: GameContext, _event: MachineEvent): void => {
    const { payload: { amount } = { amount: undefined } } = context as GameContext & { payload?: BetRequest };
    this.updateTransactionalData(
      context,
      TransactionType.Bet,
      TransactionDescription.BET_PROPOSED,
      amount,
      false,
      true,
      false
    );
  };

  updateBetTransactionalData = (context: GameContext, _event: MachineEvent): void => {
    this.updateTransactionalData(
      context,
      TransactionType.Bet,
      TransactionDescription.BET_PLACED,
      (context.payload as WagerRequestDto).amount
    );
  };

  updateFailedBetTransactionalData = (context: GameContext, event: MachineEvent): void => {
    const eventData = event.data as GcsErrorResponse;

    let transactionDescription: TransactionDescription = TransactionDescription.BET_FAILED;

    if (eventData.error?.errorCode) {
      transactionDescription = this.betErrorCodeToDescription(eventData.error.errorCode);
    }

    this.updateTransactionalData(
      context,
      TransactionType.Bet,
      transactionDescription,
      (context.payload as WagerRequestDto)?.amount,
      false,
      false,
      false,
      true
    );
  };

  updateSettleIntentTransactionalData = (context: GameContext, event: MachineEvent): void => {
    const { cashOut } = context.round.gameState;
    let { data: { win } = { win: undefined } } = event as MachineEvent & { data: { win: string } };
    const isEndGameEvent = event.type?.includes('endGame');
    const isFinalSettlement = cashOut || isEndGameEvent || this.isFinalCrashFrogSettlement(context);

    if (win === undefined || win === null) win = context.round.gameState.winAmount?.toString() ?? '0';

    const wageringState = isFinalSettlement ? WageringState.Closing : WageringState.Open;
    context.round.wageringState = wageringState;

    this.updateTransactionalData(
      context,
      TransactionType.Settle,
      TransactionDescription.SETTLEMENT_DETERMINED,
      win,
      isFinalSettlement,
      true,
      false
    );
  };

  updateSettleResponseTransactionalData = (context: GameContext, _event: MachineEvent): void => {
    const { winAmount, cashOut } = context.round.gameState;
    const isFinalSettlement = cashOut || this.isFinalCrashFrogSettlement(context);

    if (winAmount === undefined || winAmount === null) throw new RpcException(CustomInternalError(INTERNAL));

    this.updateTransactionalData(
      context,
      TransactionType.Settle,
      TransactionDescription.SETTLEMENT_FULFILLED,
      winAmount,
      isFinalSettlement
    );
  };

  updateCancelBetIntentTransactionalData = (context: GameContext, _event: MachineEvent): void => {
    let { payload: { amount } = { amount: undefined } } = context as GameContext & { payload?: BetRequest };

    if (!amount) amount = context.round.gameState.betAmount?.toString();

    this.updateTransactionalData(
      context,
      TransactionType.Cancel,
      TransactionDescription.CANCEL_INITIATED,
      amount,
      true,
      false,
      false
    );
  };

  updateCancelResponseTransactionalData = (context: GameContext, _event: MachineEvent): void => {
    const cancelAmount = context.round.gameState.betAmount;
    this.updateTransactionalData(
      context,
      TransactionType.Cancel,
      TransactionDescription.CANCEL_COMPLETED,
      cancelAmount,
      true
    );
  };

  public betErrorCodeToDescription(errorCode: number): TransactionDescription {
    switch (errorCode) {
      case 400:
        return TransactionDescription.BET_FAILED_INVALID_INPUT;
      case 401:
        return TransactionDescription.BET_FAILED_UNAUTHORIZED;
      case 402:
        return TransactionDescription.BET_FAILED_FUNDS;
      case 422:
        return TransactionDescription.BET_FAILED_TRANSFER;
      case 451:
        return TransactionDescription.BET_FAILED_REGULATORY;
      default:
        return TransactionDescription.BET_FAILED;
    }
  }
}
