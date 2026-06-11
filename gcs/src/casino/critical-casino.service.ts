import {
  CustomInternalError,
  CustomInvalidArgumentError,
} from '@flutter-global/fsp-core-common/dist/utils/errors/grpc-error';
import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { EMPTY_DESCRIPTION, INTERNAL } from 'src/exception/grpc-exception.constants';
import { GameContext, JackpotThemeConfig } from 'src/interface/interface';
import {
  BalanceRequest,
  BetRequest,
  SettleRequest,
  Transaction,
  SubTransactionType,
} from '@flutter-global/fsp-platform-proto/dist/v1.0/wagering';
import { objectIsEmpty } from 'src/utils/helper-functions';

@Injectable()
export class CriticalCasinoService {
  prepareBalanceRequest(context: GameContext): BalanceRequest {
    return { gameId: context.round.gameId };
  }

  prepareBetRequest = (context: GameContext): BetRequest => {
    const { amount } = context.payload as unknown as BetRequest;
    const { cycleId } = context.round;
    const jackpotConfig: JackpotThemeConfig = JSON.parse(context?.round?.gameState?.gameConfig?.['jackpot'] || '{}');
    let transactions: Transaction[] = [];
    const betRequest = {
      gameId: context.round.gameId,
      cycleId,
      transactionId: context.round.transactionalData?.transactionId as string,
      amount,
    };

    if (typeof amount != 'number' || amount <= 0) {
      throw new RpcException(CustomInvalidArgumentError(EMPTY_DESCRIPTION));
    }

    if (!jackpotConfig?.contributionRate) {
      return betRequest;
    }

    const jackpotContributionAmount = Number(amount) * (Number(jackpotConfig.contributionRate) / 100);
    const mainBetAmount = Number(amount) - jackpotContributionAmount;
    transactions.push({
      instanceId: `main:${context.round.gameId}`,
      type: SubTransactionType.TRANSACTION_TYPE_BASE_GAME,
      amount: mainBetAmount.toString(),
    });

    if (jackpotConfig.pools.length > 0) {
      jackpotConfig.pools.forEach(pool => {
        transactions.push({
          instanceId: `jackpot:${jackpotConfig.themeId}:${pool.poolId}`,
          type: SubTransactionType.TRANSACTION_TYPE_JACKPOT_CONTRIBUTION,
          amount: ((jackpotContributionAmount * Number(pool.poolContributionRate)) / 100).toString(),
          info: JSON.stringify({
            poolId: pool.poolId,
          }),
        });
      });
    }

    return {
      ...betRequest,
      breakdown: { transactions },
    };
  };

  prepareSettleRequest = (context: GameContext): SettleRequest => {
    const { cycleId } = context.round;
    const lastTransactionalData = context.round.transactionalData;
    const jackpotState = context.round.jackpotStateData;
    const settleAmount = context.round.gameState.winAmount?.toString() ?? '0';
    const settleRequest = {
      gameId: context.round.gameId,
      cycleId,
      transactionId: lastTransactionalData?.transactionId as string,
      cycleComplete: lastTransactionalData?.isFinalTransaction as boolean,
      amount: settleAmount,
    };

    if (objectIsEmpty(jackpotState || {})) {
      return settleRequest;
    }

    let transactions: Transaction[] = [];

    transactions.push({
      instanceId: `main:${context.round.gameId}`,
      type: SubTransactionType.TRANSACTION_TYPE_BASE_GAME,
      amount: settleAmount,
    });

    const shouldSettleJackpot =
      jackpotState?.shouldSettleJackpot === true || lastTransactionalData?.isFinalTransaction === true;

    if (shouldSettleJackpot && jackpotState?.winResult && jackpotState?.winResult.length > 0) {
      jackpotState.winResult.forEach(winResult => {
        if (winResult.isWinner && !winResult.isSettled) {
          if (!winResult.winAmount) {
            throw new RpcException(CustomInternalError(INTERNAL));
          }
          transactions.push({
            instanceId: `jackpot:${jackpotState.themeId}:${winResult.poolId}`,
            type: SubTransactionType.TRANSACTION_TYPE_JACKPOT_WIN,
            amount: winResult.winAmount.toString(),
            info: JSON.stringify({
              poolId: winResult.poolId,
            }),
          });
          winResult.isSettled = true;
        }
      });
    }

    return {
      ...settleRequest,
      breakdown: { transactions },
    };
  };
}
