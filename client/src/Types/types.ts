export interface Game {
  id: string;
  name: string;
  config: GameConfiguration | undefined;
  launchUrl: string;
  historyUrl: string;
  isDisabled: boolean;
  gameEngineServiceUrl: string;
}

export interface GameConfiguration {
  interface?: string | undefined;
  betConfiguration: BetConfiguration | undefined;
  mathsConfig: MathConfig | undefined;
  traits: string[];
  buyIn?: BuyInConfig | undefined;
  gameUIOptions?: string | undefined;
  ggnOptions?: string | undefined;
  historyUIOptions?: string | undefined;
  brand: string;
  license: string;
  version: string;
}

export interface BetConfiguration {
  type: string;
  list: number[];
  min: number;
  max: number;
  step: number;
  default: number;
}

export interface MathConfig {
  host: string;
}
export interface BuyInConfig {
  multiplier: number;
}
