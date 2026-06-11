import { createMachine, interpret } from 'xstate';
import { StateMachineService } from './state-machine.service';
import {
  GameContext,
  GameEvent,
  GameStateContext,
  MachineEvent,
  GenericEventResponse,
  ClientEventResponse,
  GcsErrorResponse,
  GameState,
} from '../interface/interface';
import {
  buildLoggingContext,
  getGameStateName,
  handleCatchErrorResponse,
  handleErrorAction,
} from '../utils/helper-functions';
import { BehaviorSubject, Subject } from 'rxjs';
import { MachineContextService } from './machine-context.service';
import { ErrorResponse } from '@flutter-global/fsp-platform-proto/dist/v1.0/common';
import { CoreLogger } from '@flutter-global/fsp-core-common';

export class StateMachine {
  public machineHandle;

  private output$ = new Subject<GenericEventResponse | ClientEventResponse | GcsErrorResponse>();

  private readonly stored$ = new BehaviorSubject<boolean>(false);

  private transitionWriteQueue: Promise<void> = Promise.resolve();

  constructor(
    private readonly stateMachineService: StateMachineService,
    private readonly machineContextService: MachineContextService,
    private readonly round: GameStateContext | undefined,
    private readonly payload?: unknown
  ) {
    this.machineHandle = this.interpret(this.round, this.payload);
  }

  public logger = new CoreLogger();

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  private readonly interpret = (round: GameStateContext | undefined, payload?: unknown) =>
    //  @ts-expect-error is used here because the expected type for the machineBody needs a stable typing.
    // prettier-ignore
    interpret(createMachine(this.machineBody(round.sessionId)).withContext({ round, payload, stored: this.stored$ })).start(getGameStateName(round?.gameState.fsmState));

  public sendEvent = (event: MachineEvent): Subject<GenericEventResponse | ClientEventResponse | GcsErrorResponse> => {
    this.output$ = new Subject<GenericEventResponse | ClientEventResponse | GcsErrorResponse>();
    this.machineHandle.send(event);
    return this.output$;
  };

  private readonly startErrorAction = (
    context: GameContext,
    event: MachineEvent,
    { _event: eventAction }: { _event: unknown }
  ): void => {
    handleErrorAction('startErrorAction', context, event, eventAction, this.output$, this.stateMachineService);
  };

  private readonly stepErrorAction = (
    context: GameContext,
    event: MachineEvent,
    { _event: eventAction }: { _event: unknown }
  ): void => {
    handleErrorAction('stepErrorAction', context, event, eventAction, this.output$, this.stateMachineService);
  };

  private readonly betErrorAction = (
    context: GameContext,
    event: MachineEvent,
    { _event: eventAction }: { _event: unknown }
  ): void => {
    handleErrorAction('betErrorAction', context, event, eventAction, this.output$, this.stateMachineService);
  };

  private readonly settleErrorAction = (
    context: GameContext,
    event: MachineEvent,
    { _event: eventAction }: { _event: unknown }
  ): void => {
    handleErrorAction('settleErrorAction', context, event, eventAction, this.output$, this.stateMachineService);
  };

  private readonly cancelBetErrorAction = (
    context: GameContext,
    event: MachineEvent,
    { _event: eventAction }: { _event: unknown }
  ): void => {
    handleErrorAction('cancelBetErrorAction', context, event, eventAction, this.output$, this.stateMachineService);
  };

  private readonly endGameErrorAction = (
    context: GameContext,
    event: MachineEvent,
    { _event: eventAction }: { _event: unknown }
  ): void => {
    handleErrorAction('endGameErrorAction', context, event, eventAction, this.output$, this.stateMachineService);
  };

  private queueTransitionWrite = (task: () => Promise<void>): Promise<void> => {
    const queuedTask = this.transitionWriteQueue.then(task, task);
    this.transitionWriteQueue = queuedTask.catch(() => undefined);
    return queuedTask;
  };

  /**
   * Stores the state transition by updating the game context and creating a new state transition.
   *
   * @param context - The current game context.
   * @param event - The event triggering the state transition.
   * @param contextUpdateCallback - A callback function to update the game context.
   */
  private async storeStateTransition(
    context: GameContext,
    event: MachineEvent,
    contextUpdateCallback: (context: GameContext, event: MachineEvent) => void
  ): Promise<void> {
    contextUpdateCallback(context, event);

    await this.queueTransitionWrite(async () => {
      try {
        await this.stateMachineService.createStateTransition(context);
      } catch (error) {
        handleCatchErrorResponse(error, this.logger, 'StateMachine.storeStateTransition');
      }
    });
  }

  private async storeTransactionalState(
    context: GameContext,
    event: MachineEvent,
    contextUpdateCallback: (context: GameContext, event: MachineEvent) => void
  ): Promise<void> {
    try {
      await this.storeStateTransition(context, event, contextUpdateCallback);
    } catch (error: unknown) {
      const err = error as { error: { code: number; message: string } };
      this.output$.next({
        error: {
          errorCode: err.error.code,
          description: `State Storage Error: ${err.error.message}`,
          errorPayload: {},
          errorMessage: 'INTERNAL',
        },
      });
      this.output$.complete();
    }
  }

  private async storeState(context: GameContext, event: MachineEvent, state: keyof typeof GameState): Promise<void> {
    await this.queueTransitionWrite(async () => {
      try {
        await this.stateMachineService.saveRoundData(context, event, state);
      } catch (error: unknown) {
        const err = error as { error: { code: number; message: string } };
        const errorObject: { error: ErrorResponse } = {
          error: {
            errorCode: err.error.code,
            description: `State Storage Error: ${err.error.message}`,
            errorPayload: {},
            errorMessage: 'INTERNAL',
          },
        };

        this.logger.error(`Error while storing the state`, { err: error });

        this.output$.next(errorObject);
        this.output$.complete();
      }
    });
  }

  private machineBody(id: string): unknown {
    const {
      updatePlaceBetIntent,
      updatePlaceBetResponse,
      updateSettleBetIntent,
      updateSettleBetResponse,
      updateCancelBetIntent,
      updateCancelBetResponse,
      updateBetErrorEvent,
      updateJackpotContributionIntent,
      updateJackpotContributionResponse,
    } = this.machineContextService;

    return {
      id,
      predictableActionArguments: true,
      initial: 'initial',
      on: { END: 'endGame' },
      states: {
        /**
         * Gameplay states.
         */
        initial: {
          entry: [
            (context: GameContext): void => {
              this.machineContextService.updateMachineState(context, 'initial');
            },
            this.machineContextService.updateOpenSessionEvent,
          ],
          on: { START: 'startRound', END: 'endGame', '*': 'startError' },
        },
        startRound: {
          entry: [
            this.machineContextService.updatePlayerStartedEvent,
            (context: GameContext): void => {
              this.machineContextService.updateMachineState(context, 'startRound');
            },
            async (context: GameContext, event: MachineEvent): Promise<void> => {
              await this.storeState(context, event, 'startRound');
            },
          ],
          always: [{ target: 'initMath' }],
        },
        initMath: {
          entry: [
            (context: GameContext): void => {
              this.machineContextService.updateMachineState(context, 'initMath');
            },
            this.machineContextService.updateInitMathEvent,
          ],
          invoke: {
            src: this.stateMachineService.initMath,
            onDone: {
              actions: [this.machineContextService.updateRoundMath],
              target: 'balance',
            },
            onError: {
              target: 'startError',
            },
          },
        },
        balance: {
          entry: [
            (context: GameContext): void => {
              this.machineContextService.updateMachineState(context, 'balance');
            },
            this.machineContextService.updateBalanceEvent,
          ],
          invoke: {
            src: this.stateMachineService.balance,
            onDone: {
              actions: [this.machineContextService.updateRoundCredits],
              target: 'ready',
            },
            onError: {
              target: 'startError',
            },
          },
        },
        ready: {
          entry: [
            this.machineContextService.updateReadyEvent,
            async (context: GameContext, event: MachineEvent): Promise<void> => {
              await this.storeState(context, event, 'ready');
            },
            this.sendOutput,
          ],
          on: {
            BET: {
              target: 'placeBet',
            },
            STEP: {
              target: 'stepDraw',
            },
            START: { target: 'balance' },
          },
        },
        placeBet: {
          entry: [
            (context: GameContext): void => {
              this.machineContextService.updateMachineState(context, 'placeBet');
            },
            async (context: GameContext, event: MachineEvent): Promise<void> =>
              this.storeTransactionalState(context, event, updatePlaceBetIntent),
          ],
          invoke: {
            src: this.stateMachineService.placeBet,
            onDone: {
              actions: [
                async (context: GameContext, event: MachineEvent): Promise<void> =>
                  this.storeTransactionalState(context, event, updatePlaceBetResponse),
              ],
              target: 'betPlaced',
            },
            onError: [
              {
                target: 'cancelBet',
                cond: this.machineContextService.isServerError,
              },
              {
                target: 'betError',
                cond: (...args: [GameContext, GameEvent]) => !this.machineContextService.isServerError(...args),
                actions: async (context: GameContext, event: MachineEvent) =>
                  this.storeTransactionalState(context, event, updateBetErrorEvent),
              },
            ],
          },
        },
        betPlaced: {
          entry: [
            (context: GameContext): void => {
              this.machineContextService.updateMachineState(context, 'betPlaced');
            },
            async (context: GameContext, event: MachineEvent): Promise<void> => {
              await this.storeState(context, event, 'betPlaced');
            },
            this.sendOutput,
          ],
          on: {
            START_GAME: {
              target: 'betDraw',
            },
            CANCEL: {
              target: 'cancelBet',
            },
            END: 'endGame',
            '*': 'betError',
          },
        },
        betDraw: {
          entry: [
            (context: GameContext): void => {
              this.machineContextService.updateMachineState(context, 'betDraw');
            },
            this.machineContextService.updatePlaceBetEvent,
          ],
          invoke: {
            src: this.stateMachineService.betDraw,
            onDone: [
              {
                actions: [
                  this.machineContextService.updateRoundMath,
                  this.machineContextService.updateWins,
                  this.machineContextService.setRoundPendingStateOn,
                ],
                target: 'running',
              },
            ],
            onError: [
              {
                target: 'cancelBet',
              },
            ],
          },
        },
        running: {
          entry: [
            (context: GameContext): void => {
              this.machineContextService.updateMachineState(context, 'running');
            },
            async (context: GameContext, event: MachineEvent): Promise<void> => {
              await this.storeState(context, event, 'running');
            },
            this.sendOutput,
          ],
          on: {
            STEP: 'stepDraw',
            END: 'endGame',
            '*': 'stepError',
          },
        },
        recordJackpotBet: {
          entry: [
            (context: GameContext): void => {
              this.machineContextService.updateMachineState(context, 'recordJackpotBet');
            },
            async (context: GameContext, event: MachineEvent): Promise<void> => {
              await this.storeTransactionalState(context, event, updateJackpotContributionIntent);
            },
          ],
          invoke: {
            src: this.stateMachineService.recordJackpotBet,
            onDone: [
              {
                actions: [
                  // update jackpot win
                  this.machineContextService.updateJackpotWin,
                  // update bet response with jackpot win
                  async (context: GameContext, event: MachineEvent): Promise<void> =>
                    this.storeTransactionalState(context, event, updateJackpotContributionResponse),
                ],
                target: 'settleBet',
              },
            ],
            onError: [
              {
                target: 'cancelBet',
              },
            ],
          },
        },
        settleBet: {
          entry: [
            (context: GameContext): void => {
              this.machineContextService.updateMachineState(context, 'settleBet');
            },
            async (context: GameContext, event: MachineEvent): Promise<void> => {
              await this.storeTransactionalState(context, event, updateSettleBetIntent);
            },
          ],
          invoke: {
            src: this.stateMachineService.settleBet,
            onDone: [
              {
                target: 'roundOver',
                cond: this.machineContextService.isCrashFrogFinalSettlement,
                actions: [
                  this.machineContextService.setRoundPendingStateOff,
                  this.machineContextService.updateJackpotSettledPools,
                  async (context: GameContext, event: MachineEvent): Promise<void> => {
                    await this.storeTransactionalState(context, event, updateSettleBetResponse);
                  },
                ],
              },
              {
                target: 'gameOver',
                cond: this.machineContextService.isEndGameWithUnsettledBet,
                actions: [
                  this.machineContextService.setRoundPendingStateOff,
                  async (context: GameContext, event: MachineEvent): Promise<void> => {
                    await this.storeTransactionalState(context, event, updateSettleBetResponse);
                  },
                ],
              },
              {
                target: 'roundOver',
                cond: this.machineContextService.isCashout,
                actions: [
                  this.machineContextService.setRoundPendingStateOff,
                  this.machineContextService.updateJackpotSettledPools,
                  async (context: GameContext, event: MachineEvent): Promise<void> => {
                    await this.storeTransactionalState(context, event, updateSettleBetResponse);
                  },
                ],
              },
              {
                target: 'ready',
                actions: [
                  this.machineContextService.setRoundPendingStateOn,
                  this.machineContextService.updateJackpotSettledPools,
                  async (context: GameContext, event: MachineEvent): Promise<void> => {
                    await this.storeTransactionalState(context, event, updateSettleBetResponse);
                  },
                ],
              },
            ],
            onError: {
              target: 'settleError',
              actions: [this.machineContextService.setRoundPendingStateOn],
            },
          },
        },
        cancelBet: {
          entry: [
            (context: GameContext): void => {
              this.machineContextService.updateMachineState(context, 'cancelBet');
            },
            async (context: GameContext, event: MachineEvent): Promise<void> =>
              this.storeTransactionalState(context, event, updateCancelBetIntent),
          ],
          invoke: {
            src: this.stateMachineService.cancelBet,
            onDone: {
              target: 'betError',
              actions: [
                async (context: GameContext, event: MachineEvent): Promise<void> =>
                  this.storeTransactionalState(context, event, updateCancelBetResponse),
                this.machineContextService.setRoundVoided,
              ],
            },
            onError: {
              target: 'cancelBetError',
            },
          },
        },
        stepDraw: {
          entry: [
            (context: GameContext): void => {
              this.machineContextService.updateMachineState(context, 'stepDraw');
            },
            this.machineContextService.updateStepEvent,
          ],
          invoke: {
            src: this.stateMachineService.stepDraw,
            onDone: [
              {
                cond: this.machineContextService.isCrashFrogStepSettlement,
                target: 'settleBet',
                actions: [this.machineContextService.updateRoundMath, this.machineContextService.updateWins],
              },
              {
                target: 'running',
                actions: [this.machineContextService.updateRoundMath, this.machineContextService.updateWins],
              },
            ],
            onError: [
              {
                target: 'stepError',
              },
            ],
          },
        },
        roundOver: {
          entry: [
            this.machineContextService.closeCycle,
            this.machineContextService.updateRoundOverEvent,
            async (context: GameContext, event: MachineEvent): Promise<void> => {
              await this.storeState(context, event, 'roundOver');
            },
            this.sendOutput,
          ],
          on: { START: 'startRound', END: 'endGame', '*': 'startError' },
        },
        gameOver: {
          entry: [
            async (context: GameContext, event: MachineEvent): Promise<void> => {
              await this.storeState(context, event, 'gameOver');
            },
            this.sendOutput,
          ],
          on: { START: 'startRound', '*': 'startError' },
        },
        endGame: {
          invoke: {
            src: this.stateMachineService.endGame,
            onDone: [
              {
                target: 'settleBet',
                cond: this.machineContextService.isEndGameWithUnsettledBet,
                actions: [this.machineContextService.updateEndGameData],
              },
              { target: 'gameOver', actions: [this.machineContextService.updateEndGameData] },
            ],
            onError: { target: 'endGameError' },
          },
        },
        /**
         * Error states.
         */

        startError: {
          entry: this.startErrorAction,
          on: { START: 'startRound', END: 'endGame', '*': 'startError' },
        },
        betError: {
          entry: [
            this.machineContextService.closeCycle,
            this.machineContextService.voidCycleOnBetError,
            async (context: GameContext, event: MachineEvent): Promise<void> => {
              await this.storeState(context, event, 'betError');
            },
            this.betErrorAction,
          ],
          on: { START: 'startRound', BET: 'placeBet', END: 'endGame', '*': 'betError' },
        },
        cancelBetError: {
          entry: [
            async (context: GameContext, event: MachineEvent): Promise<void> => {
              await this.storeState(context, event, 'cancelBetError');
            },
            this.cancelBetErrorAction,
          ],
          on: { RETRY: 'cancelBet', END: 'endGame', '*': 'cancelBetError' },
        },
        stepError: {
          entry: [
            this.machineContextService.updateStepErrorEvent,
            async (context: GameContext, event: MachineEvent): Promise<void> => {
              await this.storeState(context, event, 'stepError');
            },
            this.stepErrorAction,
          ],
          on: { STEP: 'stepDraw', END: 'endGame', START: 'balance', '*': 'stepError' },
        },
        settleError: {
          entry: [
            this.machineContextService.updateSettleErrorEvent,
            async (context: GameContext, event: MachineEvent): Promise<void> => {
              await this.storeState(context, event, 'settleError');
            },
            this.settleErrorAction,
          ],
          on: { RETRY: 'settleBet', BET: 'settleBet', END: 'endGame', '*': 'settleError' },
        },
        endGameError: {
          entry: [
            async (context: GameContext, event: MachineEvent): Promise<void> => {
              await this.storeState(context, event, 'endGameError');
            },
            this.endGameErrorAction,
          ],
          on: { END: 'endGame', '*': 'endGameError' },
        },
      },
    };
  }

  private readonly sendOutput = async (context: GameContext, event: MachineEvent): Promise<void> => {
    this.stored$.subscribe({
      next: stored => {
        if (stored) {
          this.logger.info(
            `Preparing and sending back response to the client for the session using the ID: ${context.round.sessionId}.`,
            buildLoggingContext(context)
          );
          const payload = this.stateMachineService.prepareResponse(context, event);
          this.logger.trace(`[StateMachine.sendOutput] Sending a response back to the client`, { context: payload });
          this.output$.next(payload);
          this.output$.complete();
        }
      },
    });
  };

  stop = (): void => {
    this.machineHandle.stop();
  };
}
