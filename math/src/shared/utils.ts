import { INVALID_CHOICE, INVALID_NUMBER, NUMBER_INTERVAL } from '../configuration/configuration';
import { RpcException } from '@nestjs/microservices';
import { Logger } from '@nestjs/common';
import { HighLowBetMathRequest } from 'src/interface/interface';

const logger = new Logger();

export function withinLimits(number: number): boolean {
  return number >= NUMBER_INTERVAL.min && number <= NUMBER_INTERVAL.max;
}

export function isChoiceValid(choice: boolean): boolean {
  if (choice !== undefined) return choice.toString() === 'true' || choice.toString() === 'false';

  return false;
}

export function isBetValid(betRequest: HighLowBetMathRequest): void {
  if (!withinLimits(betRequest.number)) {
    logger.log(
      `Provided number '${betRequest.number}' is outside the [${NUMBER_INTERVAL.min}, ${NUMBER_INTERVAL.max}] interval.`
    );
    throw new RpcException(INVALID_NUMBER);
  }

  if (!isChoiceValid(betRequest.isHighGuess)) {
    logger.log(`Provided choice '${betRequest.isHighGuess} is not valid.`);
    throw new RpcException(INVALID_CHOICE);
  }
}

export function isBetWon(clientNumber: number, newNumber: number | undefined, isHighGuess: boolean): boolean {
  return (
    (newNumber && isHighGuess && newNumber > clientNumber) ||
    (newNumber && !isHighGuess && newNumber < clientNumber) ||
    false
  );
}
