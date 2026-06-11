import { Injectable } from '@nestjs/common';
import {
  ExecuteEndGameMathResponse,
  GameContext,
  MachineEvent,
  ServiceResponse,
  WagerRequestDto,
  WageringState,
} from 'src/interface/interface';
import { RecordBetResponse } from '@flutter-global/fsp-core-common/dist/interfaces/proto/v1.0/jackpot-engine';
import { ConfigService } from '@nestjs/config';
import { Configuration, JACKPOT_CONFIG, JackpotConfig } from '../configuration/configuration';

@Injectable()
export class CriticalMachineContextService {
  constructor(private readonly configService: ConfigService<Configuration, true>) {}
  updateCredits = (context: GameContext, eventData: ServiceResponse): void => {
    context.round.gameState.credits = eventData.balance?.balance.toString();
  };

  updateBetAmount = (context: GameContext): void => {
    context.round.gameState.betAmount = (context.payload as WagerRequestDto)?.amount;
  };

  updateRoundWins = (context: GameContext, event: MachineEvent): void => {
    const eventData = event.data as ServiceResponse;

    context.round.gameState.winAmount = eventData.win.toString();
  };

  updateJackpotMathResult = (context: GameContext, event: MachineEvent): void => {
    const eventData = event.data as ServiceResponse;

    if (eventData.jackpotResult && context.round.jackpotStateData) {
      context.round.jackpotStateData.shouldSettleJackpot = eventData.jackpotResult.shouldSettleJackpot;
      const winResult = context.round.jackpotStateData?.winResult ?? [];
      const winningPools = eventData.jackpotResult.wonPoolIds || [];

      winningPools.forEach(winningPoolId => {
        // add not existing pools
        if (!winResult.find(existingWin => existingWin.poolId === winningPoolId)) {
          winResult.push({
            poolId: winningPoolId,
            isWinner: true,
            isSettled: false,
          });
        }
      });
    }
  };

  updateJackpotWinAmount = (context: GameContext, event: MachineEvent): void => {
    const eventData = event.data as RecordBetResponse;

    let totalJackpotWinAmount = 0;
    const winResult = eventData.success?.result || [];
    winResult.forEach(betOutcome => {
      const winResultState = context.round.jackpotStateData?.winResult.find(
        winResult => winResult.poolId === betOutcome.poolId
      );
      if (!winResultState) {
        context.round.jackpotStateData!.winResult = [
          {
            poolId: betOutcome.poolId,
            isWinner: true,
            isSettled: false,
            winAmount: betOutcome.winAmount,
          },
        ];
      } else {
        winResultState.winAmount = betOutcome.winAmount;
      }

      if (context.round.jackpotStateData?.shouldSettleJackpot) {
        totalJackpotWinAmount += Number(betOutcome.winAmount);
      }
    });

    context.round.gameState.winAmount = (Number(context.round.gameState.winAmount) + totalJackpotWinAmount).toString();

    if (context.round.jackpotStateData) {
      context.round.jackpotStateData.totalWinAmount = totalJackpotWinAmount.toString();
    }
  };

  updateJackpotWinPlaceholder = (context: GameContext, _: MachineEvent): void => {
    const totalJkpWin = context.round.jackpotStateData?.totalWinAmount ?? '0';
    const jackpotWinPlaceholder = this.configService.get<JackpotConfig>(JACKPOT_CONFIG).jackpotWinPlaceholder;

    context.round.gameDataToClient = context.round.gameDataToClient?.replaceAll(jackpotWinPlaceholder, totalJkpWin);
    context.round.gameState.mathState = context.round.gameState.mathState?.replaceAll(
      jackpotWinPlaceholder,
      totalJkpWin
    );
  };

  cycleHasUnsettledBet = (event: MachineEvent, wageringState: WageringState): boolean => {
    const eventData = event.data as ExecuteEndGameMathResponse;

    if (eventData.win) {
      eventData.win = Number(eventData.win);
    }

    const mathWin = !!eventData.win;

    if (event.type?.includes('endGame')) {
      return mathWin;
    }

    const pendingClose = wageringState === WageringState.Closing;
    const isEndGameWithUnsettledBet = mathWin && pendingClose;

    return isEndGameWithUnsettledBet;
  };
}
