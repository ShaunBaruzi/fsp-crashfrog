import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

import "./App.scss";
import "./index.css";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { GameConfiguration } from "./Types/types";
import {
  CrashFrogAction,
  CrashFrogClientState,
  CrashFrogEngineResponse,
  CrashFrogJumpUpdate,
  CrashFrogPhase,
  CrashFrogRiskConfig,
  CrashFrogRiskLevel,
  DEFAULT_CRASHFROG_RISK_CONFIG,
} from "./Types/crashfrog";

declare global {
  interface PgcEventSource {
    publishEvent: (visibility: string, topic: string, payload: Record<string, unknown>) => void;
  }

  interface PgcEventSystem {
    getEventSource: (topic: string) => PgcEventSource;
  }

  interface Window {
    webkitAudioContext?: new (contextOptions?: AudioContextOptions) => AudioContext;
    pgc: {
      eventSystem?: PgcEventSystem;
      comm: {
        SendGameRequest: (data: Record<string, unknown>) => Promise<GameActionResponse>;
      };
      lifecycle: {
        LoadProgress: (percentage: number) => void;
        LoadComplete: () => void;
      };
    };
    gameClient: {
      lifecycle: {
        Initialise: (gameClientConfig: GameConfiguration) => void;
        PlatformReady: () => void;
        InterruptRequest: (interruptReason: InterruptReason) => Promise<boolean>;
        Resume: (interruptReason: InterruptReason, resolution: Resolution) => void;
      };
    };
  }
}

interface GameActionResponse {
  gameId: string;
  gameData: string;
}

enum Criticality {
  Critical = "Critical",
  Important = "Important",
  Warning = "Warning",
  Informational = "Informational",
}

interface InterruptReason {
  criticality: Criticality;
  messageEvent?: CustomEvent;
  originEvent?: CustomEvent;
}

enum Resolution {
  Continue = "Continue",
  AbandonRound = "AbandonRound",
  AbandonSession = "AbandonSession",
  AbandonGame = "AbandonGame",
}

interface ResolvedBetConfiguration {
  min: number;
  max: number | null;
  step: number;
  defaultBet: number;
  isFixed: boolean;
}

interface EnvelopeResponse {
  credits?: string;
  win?: string;
  cashOut?: boolean;
  gameData?: string;
}

interface LandingBubble {
  id: number;
  x: number;
  y: number;
  label: string;
  tone: "danger" | "neutral";
}

interface CrashEffect {
  id: number;
  jumpIndex: number;
  columnIndex: number;
  rowIndex: number;
  x: number;
  y: number;
  displayMultiplier: number;
  riskLevel: CrashFrogRiskLevel;
  revealOriginX: number;
  revealOriginY: number;
}

interface PondPoint {
  x: number;
  y: number;
}

interface CashoutCinematicState {
  finalMultiplier: number;
  winAmount: number;
}

interface AutoplaySettings {
  betAmount: number;
  playCount: number;
  riskProfile: CrashFrogRiskLevel | "MIXED";
  cashoutMultiplier: number;
}

interface AutoplayRuntimeState {
  active: boolean;
  remaining: number;
  settings: AutoplaySettings | null;
}

interface PendingPadSelection {
  jumpIndex: number;
  rowIndex: number;
}

interface AmbientPeekFrogState {
  id: number;
  x: number;
  y: number;
  scale: number;
  variant: "red" | "brown";
  durationMs: number;
}

interface AmbientMomentState {
  id: number;
  kind: "fish-breach" | "petal-gust" | "sun-glint";
  x: number;
  y: number;
  scale: number;
  durationMs: number;
  mirrored?: boolean;
  driftX?: number;
  driftY?: number;
}

interface FinalBankCelebrationState {
  finalMultiplier: number;
  winAmount: number;
  stage: "launch" | "celebrating";
}

interface RiskPadDefinition extends PondPadDefinition {
  riskLevel: CrashFrogRiskLevel;
  projectedMultiplier: number;
  survivalChance: number;
}

interface LilyPadVariantDefinition {
  bodyPath: string;
  undersidePath: string;
  glossPath: string;
  veinPaths: string[];
  speckles: Array<{ x: number; y: number; r: number }>;
  rotation: number;
}

interface LilyPadTheme {
  fill: string;
  stroke: string;
  undersideFill: string;
  glossFill: string;
  veinStroke: string;
  speckleFill: string;
}

interface LilyPadSurfaceProps {
  seed: number;
  scale: number;
  shadowRx: number;
  shadowRy: number;
  shadowCy: number;
  shadowFill: string;
  shadowOpacity: number;
  theme: LilyPadTheme;
  shadowClassName?: string;
  surfaceClassName?: string;
  shapeClassName?: string;
  label?: string;
  labelClassName?: string;
  labelY?: number;
  labelDominantBaseline?: "middle" | "alphabetic" | "central";
  strokeWidth?: number;
  shapeOpacity?: number;
  underlay?: ReactNode;
  overlay?: ReactNode;
}

interface MusicEngine {
  context: AudioContext;
  masterGain: GainNode;
  drumGain: GainNode;
  bassGain: GainNode;
  chordGain: GainNode;
  sfxGain: GainNode;
  noiseBuffer: AudioBuffer;
  schedulerId: number | null;
  nextStepTime: number;
  stepIndex: number;
}

const MILLIUNIT_FACTOR = 1000;
const MUSIC_TEMPO = 94;
const MUSIC_STEPS_PER_BAR = 16;
const MUSIC_LOOKAHEAD_MS = 80;
const MUSIC_SCHEDULE_AHEAD_SECONDS = 0.24;
const MUSIC_MASTER_GAIN = 0.14;

const MUSIC_BASS_PATTERN: Array<number | null> = [38, null, 41, null, 45, null, 41, null, 38, null, 43, null, 45, null, 41, null];
const MUSIC_CHORD_PATTERN: Record<number, number[]> = {
  2: [50, 53, 57],
  6: [48, 52, 55],
  10: [50, 53, 57],
  14: [45, 48, 52],
};
const MUSIC_KICK_STEPS = [0, 3, 8, 10, 13];
const MUSIC_SNARE_STEPS = [4, 12];
const MUSIC_HAT_STEPS = [0, 2, 4, 6, 8, 10, 12, 14];
const MUSIC_OPEN_HAT_STEPS = [7, 15];

const LILY_PAD_VARIANTS: LilyPadVariantDefinition[] = [
  {
    bodyPath: "M 48 0 C 48 -20 24 -25 0 -25 C -24 -25 -48 -11 -48 0 C -48 11 -24 20 0 20 C 13 20 18 4 31 4 C 43 4 48 11 48 0 Z",
    undersidePath: "M 40 5 C 34 14 18 18 1 18 C -17 18 -31 13 -38 5 C -24 11 -6 10 10 10 C 20 10 24 6 32 6 C 36 6 39 6 40 5 Z",
    glossPath: "M -24 -9 C -14 -17 6 -18 23 -11 C 15 -6 2 -4 -15 -4 C -21 -4 -24 -6 -24 -9 Z",
    veinPaths: ["M -27 1 C -12 -4 1 -7 20 -10", "M -11 3 C -1 0 13 0 28 2", "M 7 7 C 15 5 23 5 31 6"],
    speckles: [{ x: -21, y: -6, r: 1.6 }, { x: 15, y: -3, r: 1.2 }, { x: -3, y: 8, r: 1.1 }],
    rotation: -5,
  },
  {
    bodyPath: "M 50 -2 C 50 -23 25 -29 -2 -28 C -27 -27 -52 -13 -52 3 C -52 15 -25 23 2 22 C 16 22 20 8 31 8 C 43 8 48 8 50 -2 Z",
    undersidePath: "M 42 6 C 35 15 18 19 0 19 C -20 19 -34 14 -42 6 C -28 11 -6 12 11 11 C 21 10 24 7 33 7 C 38 7 41 7 42 6 Z",
    glossPath: "M -26 -11 C -15 -18 8 -20 24 -13 C 18 -7 5 -5 -16 -5 C -22 -5 -25 -7 -26 -11 Z",
    veinPaths: ["M -31 2 C -16 -4 -2 -7 16 -9", "M -15 5 C -3 1 10 0 26 1", "M 10 8 C 18 6 27 6 34 7"],
    speckles: [{ x: -18, y: -10, r: 1.4 }, { x: 9, y: -6, r: 1.1 }, { x: 21, y: 4, r: 1.3 }],
    rotation: 4,
  },
  {
    bodyPath: "M 46 2 C 48 -16 29 -27 7 -26 C -8 -25 -19 -17 -24 -8 C -30 -18 -43 -19 -49 -2 C -54 14 -33 24 -4 24 C 10 24 18 10 28 10 C 38 10 45 10 46 2 Z",
    undersidePath: "M 38 8 C 30 16 16 20 -1 20 C -17 20 -30 15 -38 8 C -25 13 -7 13 7 12 C 17 12 20 9 29 9 C 33 9 36 9 38 8 Z",
    glossPath: "M -20 -10 C -10 -16 7 -18 21 -11 C 14 -6 3 -4 -11 -4 C -17 -4 -20 -6 -20 -10 Z",
    veinPaths: ["M -25 2 C -11 -3 0 -6 16 -8", "M -9 5 C 1 2 12 2 24 3", "M 5 8 C 14 7 22 7 30 8"],
    speckles: [{ x: -14, y: -8, r: 1.2 }, { x: 2, y: -2, r: 1.1 }, { x: 18, y: 6, r: 1.4 }],
    rotation: -2,
  },
  {
    bodyPath: "M 47 -1 C 46 -18 28 -27 10 -27 C -12 -27 -49 -14 -49 3 C -49 16 -23 22 1 21 C 15 21 20 7 30 5 C 36 4 41 0 47 -1 Z",
    undersidePath: "M 39 6 C 32 15 17 18 1 18 C -16 18 -30 13 -39 6 C -26 10 -8 10 8 9 C 18 8 21 6 30 5 C 34 5 37 5 39 6 Z",
    glossPath: "M -22 -12 C -10 -18 9 -19 25 -13 C 19 -8 5 -6 -14 -6 C -20 -6 -22 -8 -22 -12 Z",
    veinPaths: ["M -27 0 C -12 -5 2 -8 20 -10", "M -12 4 C 0 0 14 -1 29 0", "M 9 7 C 17 5 24 4 31 3"],
    speckles: [{ x: -18, y: -7, r: 1.3 }, { x: 11, y: -8, r: 1.2 }, { x: 24, y: 2, r: 1.1 }],
    rotation: 6,
  },
];

const START_PAD_THEME: LilyPadTheme = {
  fill: "#6fd33f",
  stroke: "#289515",
  undersideFill: "rgba(38, 113, 28, 0.72)",
  glossFill: "rgba(231, 255, 205, 0.28)",
  veinStroke: "rgba(26, 83, 17, 0.36)",
  speckleFill: "rgba(247, 255, 235, 0.22)",
};

const DECORATIVE_PAD_THEME: LilyPadTheme = {
  fill: "#73d43a",
  stroke: "#299616",
  undersideFill: "rgba(37, 111, 30, 0.62)",
  glossFill: "rgba(220, 255, 193, 0.2)",
  veinStroke: "rgba(23, 78, 21, 0.28)",
  speckleFill: "rgba(242, 255, 233, 0.16)",
};

const ACTIVE_PAD_THEME: LilyPadTheme = {
  fill: "#7ddc32",
  stroke: "#2c9918",
  undersideFill: "rgba(48, 121, 24, 0.72)",
  glossFill: "rgba(237, 255, 211, 0.3)",
  veinStroke: "rgba(26, 92, 26, 0.34)",
  speckleFill: "rgba(249, 255, 240, 0.2)",
};

function toMilliunits(value: number): number {
  return Math.round(value * MILLIUNIT_FACTOR);
}

function fromMilliunits(value: number): number {
  return value / MILLIUNIT_FACTOR;
}

function getPadVariantIndex(seed: number): number {
  return ((seed % LILY_PAD_VARIANTS.length) + LILY_PAD_VARIANTS.length) % LILY_PAD_VARIANTS.length;
}

function getPadVariantSeed(columnIndex: number, rowIndex: number, salt = 0): number {
  return columnIndex * 37 + rowIndex * 17 + salt * 13;
}

function getRiskLevelSeedOffset(riskLevel: CrashFrogRiskLevel): number {
  if (riskLevel === CrashFrogRiskLevel.SAFE) {
    return 1;
  }

  if (riskLevel === CrashFrogRiskLevel.RISKY) {
    return 5;
  }

  return 3;
}

function LilyPadSurface({
  seed,
  scale,
  shadowRx,
  shadowRy,
  shadowCy,
  shadowFill,
  shadowOpacity,
  theme,
  shadowClassName = "",
  surfaceClassName = "",
  shapeClassName = "",
  label,
  labelClassName = "",
  labelY = 8,
  labelDominantBaseline,
  strokeWidth = 4,
  shapeOpacity = 0.94,
  underlay,
  overlay,
}: LilyPadSurfaceProps) {
  const variant = LILY_PAD_VARIANTS[getPadVariantIndex(seed)] ?? LILY_PAD_VARIANTS[0];

  return (
    <g>
      <g transform={`rotate(${variant.rotation}) scale(${scale})`}>
        {underlay}
        <ellipse
          cx="0"
          cy={shadowCy}
          rx={shadowRx}
          ry={shadowRy}
          fill={shadowFill}
          opacity={shadowOpacity}
          className={`pond-pad__shadow ${shadowClassName}`}
        />
        <g className={`pond-pad__surface ${surfaceClassName}`}>
          <path d={variant.undersidePath} fill={theme.undersideFill} className="pond-pad__underside" />
          <path
            d={variant.bodyPath}
            className={`pond-pad__shape ${shapeClassName}`}
            style={{ fill: theme.fill, stroke: theme.stroke, strokeWidth, opacity: shapeOpacity }}
          />
          <path d={variant.glossPath} fill={theme.glossFill} className={`pond-pad__gloss ${shapeClassName}`} />
          {variant.veinPaths.map((veinPath, veinIndex) => (
            <path
              key={`${seed}-vein-${veinIndex}`}
              d={veinPath}
              stroke={theme.veinStroke}
              className={`pond-pad__vein ${shapeClassName}`}
            />
          ))}
          {variant.speckles.map((speckle, speckleIndex) => (
            <circle
              key={`${seed}-speckle-${speckleIndex}`}
              cx={speckle.x}
              cy={speckle.y}
              r={speckle.r}
              fill={theme.speckleFill}
              className={`pond-pad__speckle ${shapeClassName}`}
            />
          ))}
        </g>
        {overlay}
      </g>
      {label ? (
        <g transform={`scale(${scale})`}>
          <text x="0" y={labelY} textAnchor="middle" dominantBaseline={labelDominantBaseline} className={labelClassName}>
            {label}
          </text>
        </g>
      ) : null}
    </g>
  );
}

function midiToFrequency(note: number): number {
  return 440 * 2 ** ((note - 69) / 12);
}

function createNoiseBuffer(context: AudioContext): AudioBuffer {
  const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const channel = buffer.getChannelData(0);

  for (let index = 0; index < channel.length; index += 1) {
    channel[index] = Math.random() * 2 - 1;
  }

  return buffer;
}

function scheduleKick(context: AudioContext, destination: AudioNode, time: number, accent = 1): void {
  const oscillator = context.createOscillator();
  const gainNode = context.createGain();

  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(116, time);
  oscillator.frequency.exponentialRampToValueAtTime(42, time + 0.18);

  gainNode.gain.setValueAtTime(0.0001, time);
  gainNode.gain.exponentialRampToValueAtTime(0.82 * accent, time + 0.01);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, time + 0.22);

  oscillator.connect(gainNode);
  gainNode.connect(destination);
  oscillator.start(time);
  oscillator.stop(time + 0.24);
}

function scheduleSnare(context: AudioContext, noiseBuffer: AudioBuffer, destination: AudioNode, time: number): void {
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gainNode = context.createGain();

  source.buffer = noiseBuffer;
  filter.type = "highpass";
  filter.frequency.setValueAtTime(1600, time);

  gainNode.gain.setValueAtTime(0.0001, time);
  gainNode.gain.exponentialRampToValueAtTime(0.34, time + 0.008);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, time + 0.13);

  source.connect(filter);
  filter.connect(gainNode);
  gainNode.connect(destination);
  source.start(time);
  source.stop(time + 0.14);
}

function scheduleHat(context: AudioContext, noiseBuffer: AudioBuffer, destination: AudioNode, time: number, open = false): void {
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gainNode = context.createGain();

  source.buffer = noiseBuffer;
  filter.type = "highpass";
  filter.frequency.setValueAtTime(open ? 5200 : 7000, time);

  gainNode.gain.setValueAtTime(0.0001, time);
  gainNode.gain.exponentialRampToValueAtTime(open ? 0.14 : 0.09, time + 0.004);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, time + (open ? 0.18 : 0.05));

  source.connect(filter);
  filter.connect(gainNode);
  gainNode.connect(destination);
  source.start(time);
  source.stop(time + (open ? 0.2 : 0.06));
}

function scheduleBass(context: AudioContext, destination: AudioNode, time: number, note: number): void {
  const oscillator = context.createOscillator();
  const filter = context.createBiquadFilter();
  const gainNode = context.createGain();

  oscillator.type = "sawtooth";
  oscillator.frequency.setValueAtTime(midiToFrequency(note), time);
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(320, time);
  filter.Q.setValueAtTime(2.4, time);

  gainNode.gain.setValueAtTime(0.0001, time);
  gainNode.gain.exponentialRampToValueAtTime(0.16, time + 0.015);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, time + 0.26);

  oscillator.connect(filter);
  filter.connect(gainNode);
  gainNode.connect(destination);
  oscillator.start(time);
  oscillator.stop(time + 0.28);
}

function scheduleChord(context: AudioContext, destination: AudioNode, time: number, notes: number[]): void {
  notes.forEach((note, index) => {
    const oscillator = context.createOscillator();
    const filter = context.createBiquadFilter();
    const gainNode = context.createGain();

    oscillator.type = index === 0 ? "triangle" : "square";
    oscillator.frequency.setValueAtTime(midiToFrequency(note), time);
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(880 + index * 140, time);
    filter.Q.setValueAtTime(0.8, time);

    gainNode.gain.setValueAtTime(0.0001, time);
    gainNode.gain.exponentialRampToValueAtTime(0.04, time + 0.012);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, time + 0.22);

    oscillator.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(destination);
    oscillator.start(time);
    oscillator.stop(time + 0.24);
  });
}

function playJumpSound(engine: MusicEngine): void {
  const startTime = engine.context.currentTime;
  const bodyOscillator = engine.context.createOscillator();
  const bodyGain = engine.context.createGain();
  const popOscillator = engine.context.createOscillator();
  const popGain = engine.context.createGain();

  bodyOscillator.type = "triangle";
  bodyOscillator.frequency.setValueAtTime(360, startTime);
  bodyOscillator.frequency.exponentialRampToValueAtTime(620, startTime + 0.08);
  bodyOscillator.frequency.exponentialRampToValueAtTime(280, startTime + 0.18);

  bodyGain.gain.setValueAtTime(0.0001, startTime);
  bodyGain.gain.exponentialRampToValueAtTime(0.16, startTime + 0.014);
  bodyGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.22);

  popOscillator.type = "sine";
  popOscillator.frequency.setValueAtTime(540, startTime + 0.01);
  popOscillator.frequency.exponentialRampToValueAtTime(900, startTime + 0.06);

  popGain.gain.setValueAtTime(0.0001, startTime + 0.01);
  popGain.gain.exponentialRampToValueAtTime(0.08, startTime + 0.03);
  popGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.11);

  bodyOscillator.connect(bodyGain);
  bodyGain.connect(engine.sfxGain);
  popOscillator.connect(popGain);
  popGain.connect(engine.sfxGain);

  bodyOscillator.start(startTime);
  bodyOscillator.stop(startTime + 0.24);
  popOscillator.start(startTime + 0.01);
  popOscillator.stop(startTime + 0.12);
}

function playCashoutSound(engine: MusicEngine): void {
  const startTime = engine.context.currentTime;
  const notes = [74, 78, 81];

  notes.forEach((note, index) => {
    const oscillator = engine.context.createOscillator();
    const filter = engine.context.createBiquadFilter();
    const gainNode = engine.context.createGain();
    const noteTime = startTime + index * 0.05;

    oscillator.type = index === 2 ? "triangle" : "square";
    oscillator.frequency.setValueAtTime(midiToFrequency(note), noteTime);
    oscillator.frequency.exponentialRampToValueAtTime(midiToFrequency(note + 7), noteTime + 0.18);

    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1300 + index * 240, noteTime);
    filter.Q.setValueAtTime(1.1, noteTime);

    gainNode.gain.setValueAtTime(0.0001, noteTime);
    gainNode.gain.exponentialRampToValueAtTime(0.1 - index * 0.018, noteTime + 0.012);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, noteTime + 0.34);

    oscillator.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(engine.sfxGain);
    oscillator.start(noteTime);
    oscillator.stop(noteTime + 0.36);
  });
}

function playCrashSound(engine: MusicEngine): void {
  const startTime = engine.context.currentTime;
  const thunkOscillator = engine.context.createOscillator();
  const thunkGain = engine.context.createGain();
  const noiseSource = engine.context.createBufferSource();
  const noiseFilter = engine.context.createBiquadFilter();
  const noiseGain = engine.context.createGain();

  thunkOscillator.type = "sine";
  thunkOscillator.frequency.setValueAtTime(170, startTime);
  thunkOscillator.frequency.exponentialRampToValueAtTime(62, startTime + 0.22);

  thunkGain.gain.setValueAtTime(0.0001, startTime);
  thunkGain.gain.exponentialRampToValueAtTime(0.2, startTime + 0.01);
  thunkGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.26);

  noiseSource.buffer = engine.noiseBuffer;
  noiseFilter.type = "bandpass";
  noiseFilter.frequency.setValueAtTime(760, startTime);
  noiseFilter.Q.setValueAtTime(0.7, startTime);

  noiseGain.gain.setValueAtTime(0.0001, startTime);
  noiseGain.gain.exponentialRampToValueAtTime(0.18, startTime + 0.012);
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.24);

  thunkOscillator.connect(thunkGain);
  thunkGain.connect(engine.sfxGain);
  noiseSource.connect(noiseFilter);
  noiseFilter.connect(noiseGain);
  noiseGain.connect(engine.sfxGain);

  thunkOscillator.start(startTime);
  thunkOscillator.stop(startTime + 0.28);
  noiseSource.start(startTime);
  noiseSource.stop(startTime + 0.26);
}

function playCelebrateSound(engine: MusicEngine): void {
  const startTime = engine.context.currentTime;
  const notes = [67, 72, 76, 79];

  notes.forEach((note, index) => {
    const oscillator = engine.context.createOscillator();
    const filter = engine.context.createBiquadFilter();
    const gainNode = engine.context.createGain();
    const noteTime = startTime + index * 0.06;

    oscillator.type = index % 2 === 0 ? "triangle" : "square";
    oscillator.frequency.setValueAtTime(midiToFrequency(note), noteTime);
    oscillator.frequency.exponentialRampToValueAtTime(midiToFrequency(note + 5), noteTime + 0.14);

    filter.type = "bandpass";
    filter.frequency.setValueAtTime(980 + index * 180, noteTime);
    filter.Q.setValueAtTime(1.2, noteTime);

    gainNode.gain.setValueAtTime(0.0001, noteTime);
    gainNode.gain.exponentialRampToValueAtTime(0.11 - index * 0.014, noteTime + 0.015);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, noteTime + 0.24);

    oscillator.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(engine.sfxGain);
    oscillator.start(noteTime);
    oscillator.stop(noteTime + 0.26);
  });
}

function scheduleMusicStep(engine: MusicEngine, stepIndex: number, time: number): void {
  const stepInBar = stepIndex % MUSIC_STEPS_PER_BAR;

  if (MUSIC_KICK_STEPS.includes(stepInBar)) {
    scheduleKick(engine.context, engine.drumGain, time, stepInBar === 0 ? 1.08 : 0.92);
  }

  if (MUSIC_SNARE_STEPS.includes(stepInBar)) {
    scheduleSnare(engine.context, engine.noiseBuffer, engine.drumGain, time);
  }

  if (MUSIC_HAT_STEPS.includes(stepInBar)) {
    scheduleHat(engine.context, engine.noiseBuffer, engine.drumGain, time);
  }

  if (MUSIC_OPEN_HAT_STEPS.includes(stepInBar)) {
    scheduleHat(engine.context, engine.noiseBuffer, engine.drumGain, time, true);
  }

  const bassNote = MUSIC_BASS_PATTERN[stepInBar] ?? null;
  if (bassNote != null) {
    scheduleBass(engine.context, engine.bassGain, time, bassNote);
  }

  const chordNotes = MUSIC_CHORD_PATTERN[stepInBar];
  if (chordNotes) {
    scheduleChord(engine.context, engine.chordGain, time, chordNotes);
  }
}

function startMusicScheduler(engine: MusicEngine): void {
  if (engine.schedulerId != null) {
    return;
  }

  const secondsPerStep = 60 / MUSIC_TEMPO / 4;

  engine.nextStepTime = engine.context.currentTime + 0.05;
  engine.schedulerId = window.setInterval(() => {
    while (engine.nextStepTime < engine.context.currentTime + MUSIC_SCHEDULE_AHEAD_SECONDS) {
      scheduleMusicStep(engine, engine.stepIndex, engine.nextStepTime);
      engine.nextStepTime += secondsPerStep;
      engine.stepIndex = (engine.stepIndex + 1) % MUSIC_STEPS_PER_BAR;
    }
  }, MUSIC_LOOKAHEAD_MS);
}

function stopMusicScheduler(engine: MusicEngine): void {
  if (engine.schedulerId == null) {
    return;
  }

  window.clearInterval(engine.schedulerId);
  engine.schedulerId = null;
}

function createMusicEngine(): MusicEngine | null {
  const AudioContextCtor = window.AudioContext ?? window.webkitAudioContext;

  if (!AudioContextCtor) {
    return null;
  }

  const context = new AudioContextCtor();
  const masterGain = context.createGain();
  const drumGain = context.createGain();
  const bassGain = context.createGain();
  const chordGain = context.createGain();
  const sfxGain = context.createGain();

  masterGain.gain.setValueAtTime(0.0001, context.currentTime);
  drumGain.gain.value = 0.88;
  bassGain.gain.value = 0.84;
  chordGain.gain.value = 0.64;
  sfxGain.gain.value = 0.3;

  drumGain.connect(masterGain);
  bassGain.connect(masterGain);
  chordGain.connect(masterGain);
  masterGain.connect(context.destination);
  sfxGain.connect(context.destination);

  return {
    context,
    masterGain,
    drumGain,
    bassGain,
    chordGain,
    sfxGain,
    noiseBuffer: createNoiseBuffer(context),
    schedulerId: null,
    nextStepTime: 0,
    stepIndex: 0,
  };
}

function getFrogPalette(variant: "green" | "red" | "brown") {
  return variant === "red"
    ? {
        body: "#f43f5e",
        stroke: "#881337",
        belly: "#fda4af",
        limb: "#be123c",
        eye: "#ffffff",
        cheek: "#fca5a5",
      }
    : variant === "brown"
      ? {
          body: "#92400e",
          stroke: "#451a03",
          belly: "#d97706",
          limb: "#78350f",
          eye: "#fef3c7",
          cheek: "#451a03",
        }
      : {
          body: "#22c55e",
          stroke: "#14532d",
          belly: "#86efac",
          limb: "#15803d",
          eye: "#ffffff",
          cheek: "#ef4444",
        };
}

type FrogTokenExpression = "default" | "dizzy";

function FrogToken({
  variant = "green",
  mirrored = false,
  expression = "default",
  className = "",
}: {
  variant?: "green" | "red" | "brown";
  mirrored?: boolean;
  expression?: FrogTokenExpression;
  className?: string;
}) {
  const palette = getFrogPalette(variant);

  return (
    <svg viewBox="-35 -35 70 70" className={className} aria-hidden="true">
      <g transform={mirrored ? "scale(-1 1)" : undefined}>
        <ellipse cx="0" cy="18" rx="20" ry="8" fill="#000" opacity="0.28" />
        <path d="M-12,8 Q-30,-5 -22,22 Q-10,25 -5,12" fill={palette.limb} stroke={palette.stroke} strokeWidth="2.5" />
        <path d="M10,10 Q25,-5 28,22 Q18,25 15,12" fill={palette.limb} stroke={palette.stroke} strokeWidth="2.5" />
        <ellipse cx="0" cy="0" rx="24" ry="16" fill={palette.body} stroke={palette.stroke} strokeWidth="2.5" />
        <ellipse cx="5" cy="5" rx="16" ry="8" fill={palette.belly} />
        <g transform="translate(-8, -16)">
          <circle cx="0" cy="0" r="8" fill={palette.eye} stroke={palette.stroke} strokeWidth="2" />
          {expression === "dizzy" ? (
            <path
              d="M -3 -3 L 3 3 M 3 -3 L -3 3"
              fill="none"
              stroke={palette.stroke}
              strokeWidth="1.9"
              strokeLinecap="round"
            />
          ) : (
            <circle cx="2" cy="-1" r="3" fill="#000" />
          )}
        </g>
        <g transform="translate(10, -18)">
          <circle cx="0" cy="0" r="10" fill={palette.eye} stroke={palette.stroke} strokeWidth="2.5" />
          {expression === "dizzy" ? (
            <path
              d="M 0 -4.8 L 1.3 -1.5 L 4.8 -1.5 L 2.1 0.4 L 3.2 3.8 L 0 1.8 L -3.2 3.8 L -2.1 0.4 L -4.8 -1.5 L -1.3 -1.5 Z"
              fill="#fde68a"
              stroke={palette.stroke}
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
          ) : (
            <>
              <circle cx="3" cy="-1" r="4" fill="#000" />
              <circle cx="1" cy="-3" r="1.5" fill="#fff" />
            </>
          )}
        </g>
        <path d="M 8 2 Q 18 8 22 -2" fill="none" stroke={palette.stroke} strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="22" cy="-2" r="1.5" fill={palette.cheek} opacity="0.75" />
      </g>
    </svg>
  );
}

function SceneFrogToken({ variant = "green", mirrored = false, className = "" }: { variant?: "green" | "red" | "brown"; mirrored?: boolean; className?: string }) {
  const palette = getFrogPalette(variant);

  return (
    <g className={className} transform={mirrored ? "scale(-1 1)" : undefined}>
      <ellipse cx="0" cy="18" rx="20" ry="8" fill="#000" opacity="0.28" />
      <path d="M-12,8 Q-30,-5 -22,22 Q-10,25 -5,12" fill={palette.limb} stroke={palette.stroke} strokeWidth="2.5" />
      <path d="M10,10 Q25,-5 28,22 Q18,25 15,12" fill={palette.limb} stroke={palette.stroke} strokeWidth="2.5" />
      <ellipse cx="0" cy="0" rx="24" ry="16" fill={palette.body} stroke={palette.stroke} strokeWidth="2.5" />
      <ellipse cx="5" cy="5" rx="16" ry="8" fill={palette.belly} />
      <g transform="translate(-8, -16)">
        <circle cx="0" cy="0" r="8" fill={palette.eye} stroke={palette.stroke} strokeWidth="2" />
        <circle cx="2" cy="-1" r="3" fill="#000" />
      </g>
      <g transform="translate(10, -18)">
        <circle cx="0" cy="0" r="10" fill={palette.eye} stroke={palette.stroke} strokeWidth="2.5" />
        <circle cx="3" cy="-1" r="4" fill="#000" />
        <circle cx="1" cy="-3" r="1.5" fill="#fff" />
      </g>
      <path d="M 8 2 Q 18 8 22 -2" fill="none" stroke={palette.stroke} strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="22" cy="-2" r="1.5" fill={palette.cheek} opacity="0.75" />
    </g>
  );
}

function FishToken({ tone = "shadow", mirrored = false, openMouth = false, className = "" }: { tone?: "shadow" | "predator"; mirrored?: boolean; openMouth?: boolean; className?: string }) {
  const palette =
    tone === "predator"
      ? {
          body: "#0f766e",
          stroke: "#042f2e",
          belly: "#99f6e4",
          fin: "#14b8a6",
          eye: "#f8fafc",
          pupil: "#020617",
          mouth: "#fef2f2",
        }
      : {
          body: "rgba(8, 47, 73, 0.34)",
          stroke: "rgba(8, 47, 73, 0.14)",
          belly: "rgba(125, 211, 252, 0.12)",
          fin: "rgba(8, 47, 73, 0.26)",
          eye: "rgba(224, 242, 254, 0.5)",
          pupil: "rgba(2, 6, 23, 0.55)",
          mouth: "rgba(248, 250, 252, 0.35)",
        };

  return (
    <g className={className} aria-hidden="true">
      <g transform={mirrored ? "scale(-1 1)" : undefined}>
        <path d="M -30 0 Q -42 -14 -36 -22 Q -22 -16 -16 -4 Q -24 0 -30 0 Z" fill={palette.fin} stroke={palette.stroke} strokeWidth="2.5" />
        <path d="M -30 0 Q -42 14 -36 22 Q -22 16 -16 4 Q -24 0 -30 0 Z" fill={palette.fin} stroke={palette.stroke} strokeWidth="2.5" />
        <path d="M -28 0 Q -40 -10 -42 0 Q -40 10 -28 0 Z" fill={palette.fin} stroke={palette.stroke} strokeWidth="2.5" />
        <ellipse cx="2" cy="0" rx="30" ry="16" fill={palette.body} stroke={palette.stroke} strokeWidth="2.5" />
        <ellipse cx="10" cy="4" rx="18" ry="9" fill={palette.belly} />
        <path d="M -4 -4 Q 8 -20 20 -12 Q 10 -6 6 2" fill={palette.fin} stroke={palette.stroke} strokeWidth="2.5" />
        <path d="M 0 8 Q 12 20 24 10 Q 12 8 6 2" fill={palette.fin} stroke={palette.stroke} strokeWidth="2.5" />
        {openMouth ? (
          <g>
            <path d="M 18 -3 Q 31 -12 38 -1 Q 30 1 18 -3 Z" fill={palette.mouth} stroke={palette.stroke} strokeWidth="2.5" />
            <path d="M 18 3 Q 31 12 38 1 Q 30 -1 18 3 Z" fill={palette.mouth} stroke={palette.stroke} strokeWidth="2.5" />
            <path d="M 18 -1 L 34 -1" stroke={palette.stroke} strokeWidth="2" strokeLinecap="round" />
            <path d="M 22 -4 L 25 -1 L 28 -4 L 31 -1" fill="none" stroke={palette.stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M 22 4 L 25 1 L 28 4 L 31 1" fill="none" stroke={palette.stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        ) : (
          <path d="M 18 0 Q 28 -3 34 0 Q 28 3 18 0 Z" fill={palette.mouth} stroke={palette.stroke} strokeWidth="2.5" />
        )}
        <circle cx="18" cy="-6" r="5.5" fill={palette.eye} stroke={palette.stroke} strokeWidth="2" />
        <circle cx="19.5" cy="-6.5" r="2.4" fill={palette.pupil} />
        <circle cx="17.8" cy="-8.1" r="0.9" fill="#ffffff" opacity="0.85" />
      </g>
    </g>
  );
}

function DragonflyToken({ className = "" }: { className?: string }) {
  return (
    <g className={className} aria-hidden="true">
      <ellipse cx="0" cy="16" rx="18" ry="6" className="ambient-dragonfly__shadow" />
      <g className="ambient-dragonfly__wings ambient-dragonfly__wings--left">
        <path d="M -4 -4 Q -28 -18 -42 -8 Q -24 0 -6 -2" className="ambient-dragonfly__wing" />
        <path d="M -2 0 Q -24 10 -34 24 Q -14 18 -2 6" className="ambient-dragonfly__wing ambient-dragonfly__wing--rear" />
      </g>
      <g className="ambient-dragonfly__wings ambient-dragonfly__wings--right">
        <path d="M 4 -4 Q 28 -18 42 -8 Q 24 0 6 -2" className="ambient-dragonfly__wing" />
        <path d="M 2 0 Q 24 10 34 24 Q 14 18 2 6" className="ambient-dragonfly__wing ambient-dragonfly__wing--rear" />
      </g>
      <ellipse cx="0" cy="2" rx="4" ry="18" className="ambient-dragonfly__body" />
      <circle cx="0" cy="-12" r="6" className="ambient-dragonfly__head" />
      <circle cx="-2.2" cy="-13" r="1.2" className="ambient-dragonfly__eye" />
      <circle cx="2.2" cy="-13" r="1.2" className="ambient-dragonfly__eye" />
    </g>
  );
}

function PeekFrogToken({ variant = "green", className = "" }: { variant?: "green" | "red" | "brown"; className?: string }) {
  const palette = getFrogPalette(variant);

  return (
    <g className={className} aria-hidden="true">
      <ellipse cx="0" cy="12" rx="22" ry="18" fill={palette.body} stroke={palette.stroke} strokeWidth="2.8" />
      <ellipse cx="0" cy="17" rx="14" ry="9" fill={palette.belly} opacity="0.92" />
      <g transform="translate(-10, -3)">
        <circle cx="0" cy="0" r="8" fill={palette.eye} stroke={palette.stroke} strokeWidth="2.2" />
        <circle cx="2" cy="-1" r="3.1" fill="#000" />
      </g>
      <g transform="translate(10, -5)">
        <circle cx="0" cy="0" r="10" fill={palette.eye} stroke={palette.stroke} strokeWidth="2.4" />
        <circle cx="3" cy="-1" r="3.7" fill="#000" />
        <circle cx="1.2" cy="-3" r="1.2" fill="#fff" />
      </g>
      <path d="M -8 14 Q 0 20 8 14" fill="none" stroke={palette.stroke} strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="-14" cy="17" r="1.8" fill={palette.cheek} opacity="0.7" />
      <circle cx="14" cy="17" r="1.8" fill={palette.cheek} opacity="0.7" />
    </g>
  );
}

function CrashFrogWordmark({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`crashfrog-wordmark ${compact ? "crashfrog-wordmark--compact" : ""}`}>
      <span className="crashfrog-wordmark__eyebrow">Flutter Studios</span>
      <strong>
        CRASH<span>FROG</span>
      </strong>
    </div>
  );
}

type CrashFrogRiskConfigKey = keyof CrashFrogRiskConfig;

const POND_WIDTH = 1600;
const POND_HEIGHT = 900;
const CAMERA_WIDTH = 1600;
const CAMERA_SCROLL_ANCHOR = 560;
const BOARD_COLUMN_ROW_COUNTS = [3, 4, 5, 6, 7, 7, 7, 7, 7, 7, 7, 6, 5, 4, 3] as const;
const BOARD_TOTAL_COLUMNS = BOARD_COLUMN_ROW_COUNTS.length;
const BOARD_TOTAL_ROWS = 11;
const BOARD_START_ROW_INDEX = 5;
const BOARD_START_X = 470;
const BOARD_START_Y = 120;
const BOARD_PAD_X_SPACING = 186;
const BOARD_PAD_Y_SPACING = 74;
const LAST_PAD_VISIBLE_RADIUS = 48;
const FINAL_BANK_GAP = 30;
const FINAL_BANK_WIDTH = 260;
const DECORATIVE_LILY_PAD_SCALE = 1.23;
const ACTIVE_LILY_PAD_SCALE = 1.36;
const START_LILY_PAD_SCALE = 1.52;
const START_SCREEN_FROG_SCALE = 1.58;
const AUTO_ACTION_DELAY_MS = 220;
const FROG_JUMP_DURATION_MS = 440;
const RESULT_PRESENTATION_HOLD_MS = 1500;
const RESULT_PRESENTATION_CLOSE_MS = 180;
const MAX_WIN_BANK_JUMP_DELAY_MS = 180;
const MAX_WIN_BANK_CELEBRATION_MS = 1400;
const MAX_WIN_CHEER_ECHO_MS = 320;
const AUTOPLAY_COUNT_OPTIONS = [10, 25, 50, 100] as const;
const AUTOPLAY_CASHOUT_OPTIONS = [1.2, 1.5, 2, 3, 5] as const;
const DEFAULT_PATH_ROW_PATTERN = [5, 4, 6, 5, 4, 6, 5, 4, 6, 5, 4, 6, 5, 4, 5] as const;
const DEBUG_RISK_CONFIG_STORAGE_KEY = "crashfrog.debug.risk-config.v1";
const DEBUG_ALWAYS_WIN_STORAGE_KEY = "crashfrog.debug.always-win.v1";
const AMBIENT_SHADOW_FISH = [
  { id: "fish-1", x: 420, y: 414, scale: 0.5, mirrored: false, duration: "19s", delay: "0s", route: "route-a" },
  { id: "fish-2", x: 968, y: 548, scale: 0.46, mirrored: true, duration: "22s", delay: "-5.2s", route: "route-b" },
  { id: "fish-3", x: 1324, y: 326, scale: 0.54, mirrored: true, duration: "18s", delay: "-9.4s", route: "route-c" },
  { id: "fish-4", x: 760, y: 246, scale: 0.42, mirrored: false, duration: "24s", delay: "-12.8s", route: "route-d" },
  { id: "fish-5", x: 930, y: 668, scale: 0.62, mirrored: true, duration: "17s", delay: "-7.5s", route: "route-b" },
  { id: "fish-6", x: 1210, y: 744, scale: 0.58, mirrored: true, duration: "20s", delay: "-11.6s", route: "route-c" },
] as const;
const AMBIENT_BUBBLE_STREAMS = [
  { id: "bubble-1", x: 732, y: 704, scale: 1, duration: "9.8s", delay: "-1.2s" },
  { id: "bubble-2", x: 1082, y: 782, scale: 1.15, duration: "11.6s", delay: "-5.4s" },
  { id: "bubble-3", x: 1346, y: 648, scale: 0.9, duration: "10.2s", delay: "-8.1s" },
] as const;
const BIRD_SILHOUETTES = [
  { id: "bird-1", x: 244, y: 92, scale: 0.9, delay: "0s" },
  { id: "bird-2", x: 1188, y: 118, scale: 1.05, delay: "-6s" },
] as const;
const AMBIENT_PEEK_VARIANTS = ["red", "brown"] as const;
const FINAL_BANK_FROGS = [
  { id: "brown-left", x: -70, y: 12, scale: 1.28, variant: "brown" as const, mirrored: true, delay: "-0.12s" },
  { id: "brown-back", x: 0, y: -16, scale: 1.22, variant: "brown" as const, mirrored: false, delay: "-0.28s" },
  { id: "red-right", x: 74, y: 18, scale: 1.28, variant: "red" as const, mirrored: false, delay: "-0.2s" },
] as const;

function getRandomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function createAmbientPeekFrog(pondWidth: number): AmbientPeekFrogState {
  const horizontalPadding = Math.min(340, Math.max(220, pondWidth * 0.16));
  const spawnMinX = horizontalPadding;
  const spawnMaxX = Math.max(spawnMinX + 40, pondWidth - horizontalPadding);
  const variant = AMBIENT_PEEK_VARIANTS[Math.floor(Math.random() * AMBIENT_PEEK_VARIANTS.length)] ?? "red";

  return {
    id: Date.now() + Math.floor(Math.random() * 1000),
    x: getRandomBetween(spawnMinX, spawnMaxX),
    y: getRandomBetween(260, 770),
    scale: getRandomBetween(0.78, 0.96),
    variant,
    durationMs: Math.round(getRandomBetween(1900, 2500)),
  };
}

function createAmbientMoment(pondWidth: number): AmbientMomentState {
  const roll = Math.random();
  const safeMinX = 360;
  const safeMaxX = Math.max(safeMinX + 120, pondWidth - 280);

  if (roll < 0.34) {
    return {
      id: Date.now() + Math.floor(Math.random() * 1000),
      kind: "fish-breach",
      x: getRandomBetween(safeMinX, safeMaxX),
      y: getRandomBetween(310, 760),
      scale: getRandomBetween(0.72, 1.08),
      durationMs: Math.round(getRandomBetween(1500, 2100)),
      mirrored: Math.random() > 0.5,
    };
  }

  if (roll < 0.68) {
    return {
      id: Date.now() + Math.floor(Math.random() * 1000),
      kind: "petal-gust",
      x: getRandomBetween(safeMinX, safeMaxX - 120),
      y: getRandomBetween(180, 700),
      scale: getRandomBetween(0.9, 1.2),
      durationMs: Math.round(getRandomBetween(4200, 5600)),
      driftX: getRandomBetween(110, 210),
      driftY: getRandomBetween(-26, 34),
    };
  }

  return {
    id: Date.now() + Math.floor(Math.random() * 1000),
    kind: "sun-glint",
    x: getRandomBetween(safeMinX, safeMaxX),
    y: getRandomBetween(160, 760),
    scale: getRandomBetween(0.84, 1.16),
    durationMs: Math.round(getRandomBetween(2200, 3400)),
  };
}
const RISK_CONFIG_FIELDS: Array<{
  key: CrashFrogRiskConfigKey;
  label: string;
  helper: string;
}> = [
  { key: "targetRtp", label: "Target RTP", helper: "Perfect cashout return target" },
  { key: "safeSurvival", label: "Safe Survival", helper: "Brown lane d10 survive rate" },
  { key: "balancedSurvival", label: "Balanced Survival", helper: "Green lane d10 survive rate" },
  { key: "riskySurvival", label: "Risky Survival", helper: "Red lane d10 survive rate" },
];

function roundRiskValue(value: number): number {
  return Math.round(value * 10) / 10;
}

function sanitizeRiskConfig(candidate?: Partial<CrashFrogRiskConfig> | null): CrashFrogRiskConfig {
  const nextConfig: CrashFrogRiskConfig = {
    targetRtp: Math.min(0.99, Math.max(0.5, Number(Number(candidate?.targetRtp ?? DEFAULT_CRASHFROG_RISK_CONFIG.targetRtp).toFixed(2)))),
    safeSurvival: Math.min(0.9, Math.max(0.1, roundRiskValue(Number(candidate?.safeSurvival ?? DEFAULT_CRASHFROG_RISK_CONFIG.safeSurvival)))),
    balancedSurvival: Math.min(0.9, Math.max(0.1, roundRiskValue(Number(candidate?.balancedSurvival ?? DEFAULT_CRASHFROG_RISK_CONFIG.balancedSurvival)))),
    riskySurvival: Math.min(0.9, Math.max(0.1, roundRiskValue(Number(candidate?.riskySurvival ?? DEFAULT_CRASHFROG_RISK_CONFIG.riskySurvival)))),
  };

  if (nextConfig.safeSurvival <= nextConfig.balancedSurvival || nextConfig.balancedSurvival <= nextConfig.riskySurvival) {
    return { ...DEFAULT_CRASHFROG_RISK_CONFIG };
  }

  return nextConfig;
}

function isRiskConfigValid(config: CrashFrogRiskConfig): boolean {
  return config.safeSurvival > config.balancedSurvival && config.balancedSurvival > config.riskySurvival;
}

function loadStoredRiskConfig(): CrashFrogRiskConfig {
  try {
    const storedValue = window.localStorage.getItem(DEBUG_RISK_CONFIG_STORAGE_KEY);

    if (!storedValue) {
      return { ...DEFAULT_CRASHFROG_RISK_CONFIG };
    }

    return sanitizeRiskConfig(JSON.parse(storedValue) as Partial<CrashFrogRiskConfig>);
  } catch {
    return { ...DEFAULT_CRASHFROG_RISK_CONFIG };
  }
}

function loadStoredAlwaysWin(): boolean {
  try {
    return window.localStorage.getItem(DEBUG_ALWAYS_WIN_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

interface PondPadDefinition extends PondPoint {
  id: string;
  columnIndex: number;
  rowIndex: number;
}

function getColumnInset(columnIndex: number): number {
  const padCount = BOARD_COLUMN_ROW_COUNTS[columnIndex] ?? 0;
  return Math.floor((BOARD_TOTAL_ROWS - padCount) / 2);
}

function hasPadAt(columnIndex: number, rowIndex: number): boolean {
  const columnPadCount = BOARD_COLUMN_ROW_COUNTS[columnIndex];

  if (!columnPadCount) {
    return false;
  }

  const inset = getColumnInset(columnIndex);
  return rowIndex >= inset && rowIndex < inset + columnPadCount;
}

function getPadPosition(columnIndex: number, rowIndex: number): PondPoint {
  return {
    x: BOARD_START_X + columnIndex * BOARD_PAD_X_SPACING,
    y: BOARD_START_Y + rowIndex * BOARD_PAD_Y_SPACING,
  };
}

function getInitialRenderedColumns(): number {
  return BOARD_TOTAL_COLUMNS;
}

function getFallbackRowIndex(jumpIndex: number): number {
  return DEFAULT_PATH_ROW_PATTERN[Math.max(0, Math.min(jumpIndex, DEFAULT_PATH_ROW_PATTERN.length - 1))] ?? BOARD_START_ROW_INDEX;
}

function getForwardPadPosition(jumpIndex: number, rowIndex = getFallbackRowIndex(jumpIndex)): PondPoint {
  const safeColumnIndex = Math.max(0, Math.min(jumpIndex, BOARD_TOTAL_COLUMNS - 1));
  const safeRowIndex = hasPadAt(safeColumnIndex, rowIndex)
    ? rowIndex
    : getFallbackRowIndex(safeColumnIndex);

  return {
    x: getPadPosition(safeColumnIndex, safeRowIndex).x,
    y: getPadPosition(safeColumnIndex, safeRowIndex).y,
  };
}

function getFinalBankStartX(totalColumns: number): number {
  const safeColumns = Math.max(1, Math.min(totalColumns, BOARD_TOTAL_COLUMNS));
  return getPadPosition(safeColumns - 1, BOARD_START_ROW_INDEX).x + LAST_PAD_VISIBLE_RADIUS + FINAL_BANK_GAP;
}

function getPondWidth(totalColumns: number): number {
  if (totalColumns <= 0) {
    return POND_WIDTH;
  }

  return Math.max(POND_WIDTH, getFinalBankStartX(totalColumns) + FINAL_BANK_WIDTH);
}

function buildPondPads(totalColumns: number): PondPadDefinition[] {
  const pads: PondPadDefinition[] = [];
  const columnCount = Math.max(0, Math.min(totalColumns, BOARD_TOTAL_COLUMNS));

  for (let columnIndex = 0; columnIndex < columnCount; columnIndex += 1) {
    for (let rowIndex = 0; rowIndex < BOARD_TOTAL_ROWS; rowIndex += 1) {
      if (!hasPadAt(columnIndex, rowIndex)) {
        continue;
      }

      const position = getPadPosition(columnIndex, rowIndex);
      pads.push({
        id: `${columnIndex}-${rowIndex}`,
        columnIndex,
        rowIndex,
        x: position.x,
        y: position.y,
      });
    }
  }

  return pads;
}

function getCameraXForPosition(positionX: number, pondWidth: number): number {
  return Math.max(0, Math.min(positionX - CAMERA_SCROLL_ANCHOR, pondWidth - CAMERA_WIDTH));
}

const START_FROG_POSITION = {
  x: 120,
  y: getPadPosition(0, BOARD_START_ROW_INDEX).y,
};

const START_LILY_POSITION = {
  x: getPadPosition(0, BOARD_START_ROW_INDEX).x - 143,
  y: getPadPosition(0, BOARD_START_ROW_INDEX).y,
};

function getFinalBankPosition(totalColumns: number): PondPoint {
  const finalBankStartX = getFinalBankStartX(totalColumns);

  return {
    x: finalBankStartX + 108,
    y: 642,
  };
}

function buildVisualJumpPosition(jump: CrashFrogJumpUpdate): PondPoint {
  if (
    Number.isInteger(jump.gridPosition?.columnIndex) &&
    Number.isInteger(jump.gridPosition?.rowIndex) &&
    hasPadAt(jump.gridPosition.columnIndex, jump.gridPosition.rowIndex)
  ) {
    return getPadPosition(jump.gridPosition.columnIndex, jump.gridPosition.rowIndex);
  }

  if (Number.isFinite(jump.target?.x) && Number.isFinite(jump.target?.y)) {
    return {
      x: Number(jump.target.x),
      y: Number(jump.target.y),
    };
  }

  return getForwardPadPosition(jump.jumpIndex, jump.gridPosition?.rowIndex ?? getFallbackRowIndex(jump.jumpIndex));
}

function getPadPalette(riskLevel: CrashFrogRiskLevel): { fill: string; stroke: string } {
  if (riskLevel === CrashFrogRiskLevel.SAFE) {
    return { fill: "#78d487", stroke: "#2f8f56" };
  }

  if (riskLevel === CrashFrogRiskLevel.RISKY) {
    return { fill: "#d97b74", stroke: "#a24b46" };
  }

  return { fill: "#d7b45e", stroke: "#9a7230" };
}

function getLandedPadTheme(riskLevel: CrashFrogRiskLevel): LilyPadTheme {
  const palette = getPadPalette(riskLevel);

  const detailTone =
    riskLevel === CrashFrogRiskLevel.SAFE
      ? {
          undersideFill: "rgba(41, 111, 66, 0.72)",
          glossFill: "rgba(234, 255, 241, 0.24)",
          veinStroke: "rgba(35, 91, 58, 0.32)",
          speckleFill: "rgba(242, 255, 246, 0.18)",
        }
      : riskLevel === CrashFrogRiskLevel.RISKY
        ? {
            undersideFill: "rgba(120, 63, 57, 0.72)",
            glossFill: "rgba(255, 228, 224, 0.22)",
            veinStroke: "rgba(120, 67, 61, 0.3)",
            speckleFill: "rgba(255, 240, 238, 0.16)",
          }
        : {
            undersideFill: "rgba(115, 82, 31, 0.74)",
            glossFill: "rgba(255, 244, 210, 0.24)",
            veinStroke: "rgba(128, 93, 34, 0.3)",
            speckleFill: "rgba(255, 247, 226, 0.16)",
          };

  return {
    fill: palette.fill,
    stroke: palette.stroke,
    ...detailTone,
  };
}

function getCandidatePadTheme(riskLevel: CrashFrogRiskLevel): LilyPadTheme {
  if (riskLevel === CrashFrogRiskLevel.SAFE) {
    return {
      ...ACTIVE_PAD_THEME,
      fill: "#89db95",
      stroke: "#2f8f56",
      undersideFill: "rgba(42, 117, 69, 0.76)",
      glossFill: "rgba(236, 255, 242, 0.34)",
      veinStroke: "rgba(38, 99, 61, 0.34)",
      speckleFill: "rgba(246, 255, 248, 0.2)",
    };
  }

  if (riskLevel === CrashFrogRiskLevel.RISKY) {
    return {
      ...ACTIVE_PAD_THEME,
      fill: "#df857d",
      stroke: "#a24b46",
      undersideFill: "rgba(126, 69, 64, 0.78)",
      glossFill: "rgba(255, 233, 229, 0.28)",
      veinStroke: "rgba(126, 69, 64, 0.32)",
      speckleFill: "rgba(255, 241, 239, 0.18)",
    };
  }

  return {
    ...ACTIVE_PAD_THEME,
    fill: "#ddb969",
    stroke: "#9a7230",
    undersideFill: "rgba(124, 91, 39, 0.76)",
    glossFill: "rgba(255, 245, 214, 0.3)",
    veinStroke: "rgba(133, 99, 44, 0.32)",
    speckleFill: "rgba(255, 247, 228, 0.18)",
  };
}

function getCandidateRiskAccent(riskLevel: CrashFrogRiskLevel): { ring: string; glow: string; glowOpacity: number } {
  if (riskLevel === CrashFrogRiskLevel.SAFE) {
    return {
      ring: "#c8f2d0",
      glow: "#95e3a3",
      glowOpacity: 0.22,
    };
  }

  if (riskLevel === CrashFrogRiskLevel.RISKY) {
    return {
      ring: "#f3b0a9",
      glow: "#dd7c74",
      glowOpacity: 0.2,
    };
  }

  return {
    ring: "#f3de9b",
    glow: "#ddb969",
    glowOpacity: 0.19,
  };
}

function renderDecorativePadExtras(seed: number): ReactNode {
  const extraVariant = ((seed % 5) + 5) % 5;

  if (extraVariant === 0) {
    return null;
  }

  if (extraVariant === 1) {
    return (
      <g className="pond-pad__extra pond-pad__extra--petals">
        <ellipse cx="-10" cy="-10" rx="5.5" ry="3.8" transform="rotate(-24 -10 -10)" />
        <ellipse cx="-3" cy="-13" rx="4.8" ry="3.2" transform="rotate(18 -3 -13)" />
        <ellipse cx="5" cy="-9" rx="4.2" ry="3" transform="rotate(-10 5 -9)" />
        <circle cx="-2" cy="-10" r="1.4" className="pond-pad__extra-center" />
      </g>
    );
  }

  if (extraVariant === 2) {
    return (
      <g className="pond-pad__extra pond-pad__extra--duckweed">
        <circle cx="16" cy="-6" r="3.2" />
        <circle cx="21" cy="-2" r="2.8" />
        <circle cx="12" cy="-1" r="2.6" />
        <circle cx="18" cy="3" r="2.2" />
        <circle cx="23" cy="4" r="1.8" />
      </g>
    );
  }

  if (extraVariant === 3) {
    return (
      <g className="pond-pad__extra pond-pad__extra--reeds">
        <path d="M 26 -14 C 28 -24 31 -31 34 -38" />
        <path d="M 31 -10 C 34 -20 38 -28 43 -35" />
        <path d="M 36 -7 C 40 -15 46 -21 52 -25" />
        <path d="M 29 -25 C 22 -22 18 -16 16 -9" className="pond-pad__extra-leaf" />
        <path d="M 39 -23 C 47 -21 52 -16 54 -10" className="pond-pad__extra-leaf" />
      </g>
    );
  }

  return (
    <g className="pond-pad__extra pond-pad__extra--mixed">
      <circle cx="-18" cy="-8" r="2.6" className="pond-pad__extra--duckweed" />
      <circle cx="-13" cy="-5" r="2.2" className="pond-pad__extra--duckweed" />
      <ellipse cx="13" cy="-12" rx="4.8" ry="3.3" transform="rotate(22 13 -12)" className="pond-pad__extra--petals" />
      <ellipse cx="19" cy="-9" rx="4.2" ry="2.8" transform="rotate(-14 19 -9)" className="pond-pad__extra--petals" />
    </g>
  );
}

function renderDecorativeWaterAccent(seed: number): ReactNode {
  const accentVariant = ((seed % 6) + 6) % 6;

  if (accentVariant === 0 || accentVariant === 1) {
    return null;
  }

  if (accentVariant === 2 || accentVariant === 3) {
    return (
      <g className={`water-accent water-accent--sparkles water-accent--sparkles-${accentVariant}`}>
        <g transform="translate(56 -18)">
          <path d="M 0 -6 L 0 6 M -6 0 L 6 0" className="water-accent__sparkle" />
          <circle cx="12" cy="8" r="1.8" className="water-accent__dot" />
          <path d="M 24 -1 L 24 5 M 21 2 L 27 2" className="water-accent__sparkle water-accent__sparkle--small" />
        </g>
      </g>
    );
  }

  return (
    <g className={`water-accent water-accent--petals water-accent--petals-${accentVariant}`}>
      <g transform="translate(-54 20)">
        <ellipse cx="0" cy="0" rx="4.6" ry="2.8" transform="rotate(-12 0 0)" className="water-accent__petal" />
        <ellipse cx="11" cy="-5" rx="3.8" ry="2.4" transform="rotate(18 11 -5)" className="water-accent__petal water-accent__petal--light" />
        <ellipse cx="23" cy="2" rx="4.2" ry="2.6" transform="rotate(-28 23 2)" className="water-accent__petal" />
      </g>
    </g>
  );
}

function getRiskLevelLabel(riskLevel: CrashFrogRiskLevel): string {
  return riskLevel === CrashFrogRiskLevel.SAFE ? "Safe" : riskLevel === CrashFrogRiskLevel.RISKY ? "Risky" : "Balanced";
}

function getSurvivalChance(riskLevel: CrashFrogRiskLevel, riskConfig: CrashFrogRiskConfig): number {
  if (riskLevel === CrashFrogRiskLevel.SAFE) {
    return riskConfig.safeSurvival;
  }

  if (riskLevel === CrashFrogRiskLevel.RISKY) {
    return riskConfig.riskySurvival;
  }

  return riskConfig.balancedSurvival;
}

function getProjectedRiskMultiplier(
  currentMultiplier: number,
  riskLevel: CrashFrogRiskLevel,
  riskConfig: CrashFrogRiskConfig,
  firstChoiceComplete: boolean,
): number {
  const pricingBase = firstChoiceComplete ? currentMultiplier : riskConfig.targetRtp;
  return Math.max(1, Math.floor((pricingBase / getSurvivalChance(riskLevel, riskConfig)) * 100) / 100);
}

function pickNearestAvailableRow(validRows: number[], preferredRow: number, takenRows: number[]): number {
  for (let offset = 0; offset <= BOARD_TOTAL_ROWS; offset += 1) {
    const lowerRow = preferredRow - offset;
    if (validRows.includes(lowerRow) && !takenRows.includes(lowerRow)) {
      return lowerRow;
    }

    const upperRow = preferredRow + offset;
    if (offset !== 0 && validRows.includes(upperRow) && !takenRows.includes(upperRow)) {
      return upperRow;
    }
  }

  return validRows.find((rowIndex) => !takenRows.includes(rowIndex)) ?? validRows[0] ?? preferredRow;
}

function getAvailableNextPads(
  currentJumpIndex: number,
  currentRowIndex: number,
  pads: PondPadDefinition[],
  currentMultiplier: number,
  firstChoiceComplete: boolean,
  riskConfig: CrashFrogRiskConfig,
): RiskPadDefinition[] {
  const nextColumnIndex = currentJumpIndex + 1;

  if (nextColumnIndex < 0 || nextColumnIndex >= BOARD_TOTAL_COLUMNS) {
    return [];
  }

  const validRows = pads
    .filter((pad) => pad.columnIndex === nextColumnIndex)
    .map((pad) => pad.rowIndex)
    .sort((left, right) => left - right);

  if (validRows.length === 0) {
    return [];
  }

  const selectedRows = [
    pickNearestAvailableRow(validRows, currentRowIndex - 1, []),
    pickNearestAvailableRow(validRows, currentRowIndex, [pickNearestAvailableRow(validRows, currentRowIndex - 1, [])]),
  ];
  const riskyRow = pickNearestAvailableRow(validRows, currentRowIndex + 1, selectedRows);
  const [safeRow, balancedRow] = selectedRows;

  const rowByRiskLevel = new Map<CrashFrogRiskLevel, number>([
    [CrashFrogRiskLevel.SAFE, safeRow],
    [CrashFrogRiskLevel.BALANCED, balancedRow],
    [CrashFrogRiskLevel.RISKY, riskyRow],
  ]);

  return [CrashFrogRiskLevel.SAFE, CrashFrogRiskLevel.BALANCED, CrashFrogRiskLevel.RISKY]
    .map((riskLevel) => {
      const rowIndex = rowByRiskLevel.get(riskLevel);
      const pad = pads.find((candidatePad) => candidatePad.columnIndex === nextColumnIndex && candidatePad.rowIndex === rowIndex);

      if (!pad || rowIndex == null) {
        return null;
      }

      return {
        ...pad,
        riskLevel,
        projectedMultiplier: getProjectedRiskMultiplier(currentMultiplier, riskLevel, riskConfig, firstChoiceComplete),
        survivalChance: getSurvivalChance(riskLevel, riskConfig),
      } satisfies RiskPadDefinition;
    })
    .filter((pad): pad is RiskPadDefinition => pad !== null);
}

function getBubbleTone(jump: CrashFrogJumpUpdate): LandingBubble["tone"] {
  if (jump.willCrash) {
    return "danger";
  }

  return "neutral";
}

function parseEnvelopeResponse(response: GameActionResponse): {
  payload: CrashFrogEngineResponse | null;
  credits: number;
  win: number;
} {
  const envelope = JSON.parse(response.gameData || "{}") as EnvelopeResponse;
  const payload = envelope.gameData
    ? (JSON.parse(envelope.gameData) as CrashFrogEngineResponse)
    : null;

  return {
    payload,
    credits: Number(envelope.credits || 0),
    win: Number(envelope.win || 0),
  };
}

function getBetConfiguration(gameClientConfig?: GameConfiguration): ResolvedBetConfiguration {
  const betConfiguration = gameClientConfig?.betConfiguration;
  const min = Number(betConfiguration?.min || 1);
  const maxValue = Number(betConfiguration?.max || 0);
  const max = maxValue > 0 ? maxValue : null;
  const step = Math.max(1, Number(betConfiguration?.step || 1));
  const defaultBet = Math.max(min, Number(betConfiguration?.default || min));

  return {
    min,
    max,
    step,
    defaultBet,
    isFixed: max !== null && min === max,
  };
}

function formatMultiplier(value: number): string {
  return `${value.toFixed(2)}x`;
}

function formatCurrency(value: number): string {
  return `${fromMilliunits(value).toFixed(2)}`;
}

function formatPercentage(value: number): string {
  return `${Math.round(value * 100)}%`;
}

function formatBetChipValue(value: number): string {
  return `$${Number.isInteger(value) ? value.toFixed(0) : value.toFixed(2)}`;
}

type PlatformGameStatus = "gameActive" | "gameIdle" | "gameAnimationCompleted";

function publishPlatformGameEvent(payload: Record<string, unknown>): void {
  try {
    window.pgc?.eventSystem?.getEventSource("Game")?.publishEvent("Public", "Game", payload);
  } catch (error) {
    console.error("Failed to publish platform game event", error);
  }
}

function publishPlatformBalance(balanceMilliunits: number): void {
  publishPlatformGameEvent({
    name: "balanceUpdated",
    balance: balanceMilliunits,
  });
}

function publishPlatformStake(stakeMilliunits: number): void {
  publishPlatformGameEvent({
    name: "stakeUpdated",
    stakeAmount: stakeMilliunits,
  });
}

function publishPlatformWin(winMilliunits: number): void {
  publishPlatformGameEvent({
    name: "winUpdate",
    winAmount: winMilliunits,
  });
}

function publishPlatformGameStatus(updatedGameStatus: PlatformGameStatus): void {
  publishPlatformGameEvent({
    name: "gameStatusUpdated",
    updatedGameStatus,
  });
}

function publishPlatformAutoplayStatus(active: boolean): void {
  publishPlatformGameEvent({
    name: active ? "autoPlayStarted" : "autoPlayStopped",
  });
}

function resolveSettledStakeMilliunits(clientState: CrashFrogClientState, fallbackBetAmount: number): number {
  if ("betAmount" in clientState && typeof clientState.betAmount === "number") {
    return toMilliunits(clientState.betAmount);
  }

  return toMilliunits(fallbackBetAmount);
}

function getAutoplayRiskLabel(riskProfile: CrashFrogRiskLevel | "MIXED"): string {
  return riskProfile === "MIXED" ? "Mixed" : getRiskLevelLabel(riskProfile);
}

function clampAutoplayCashoutMultiplier(value: number): number {
  return Math.max(1.01, Number(value.toFixed(2)));
}

function getAutoplayBetOptions(betConfig: ResolvedBetConfiguration, currentBet: number): number[] {
  if (betConfig.isFixed) {
    return [betConfig.defaultBet];
  }

  const values = new Set<number>([betConfig.min, betConfig.defaultBet, currentBet]);

  for (let offset = 1; offset <= 2; offset += 1) {
    values.add(currentBet - betConfig.step * offset);
    values.add(currentBet + betConfig.step * offset);
  }

  if (betConfig.max != null) {
    values.add(betConfig.max);
  }

  return Array.from(values)
    .filter((value) => Number.isFinite(value) && value >= betConfig.min && (betConfig.max == null || value <= betConfig.max))
    .map((value) => Number(value.toFixed(2)))
    .sort((left, right) => left - right);
}

interface RoundResultPresentationProps {
  tone: "cashout" | "crash";
  title: string;
  detail?: string;
  onAcknowledge: () => void | Promise<void>;
  isBusy: boolean;
}

interface AutoplayPopoverProps {
  betOptions: number[];
  settings: AutoplaySettings;
  canSave: boolean;
  onChangeBet: (betAmount: number) => void;
  onChangePlayCount: (playCount: number) => void;
  onChangeRiskProfile: (riskProfile: CrashFrogRiskLevel | "MIXED") => void;
  onChangeCashoutMultiplier: (cashoutMultiplier: number) => void;
  onClose: () => void;
  onSave: () => void;
}

function CrashResultLilyPad({ seed, className = "" }: { seed: number; className?: string }) {
  return (
    <svg viewBox="-72 -54 144 108" className={className} aria-hidden="true">
      <LilyPadSurface
        seed={seed}
        scale={0.94}
        shadowRx={34}
        shadowRy={10}
        shadowCy={22}
        shadowFill="rgba(8, 47, 73, 0.24)"
        shadowOpacity={1}
        theme={{
          fill: "#72d74d",
          stroke: "#2e8e25",
          undersideFill: "rgba(41, 111, 46, 0.74)",
          glossFill: "rgba(231, 255, 240, 0.3)",
          veinStroke: "rgba(32, 91, 43, 0.34)",
          speckleFill: "rgba(245, 255, 242, 0.22)",
        }}
        strokeWidth={4.2}
        shapeOpacity={0.96}
      />
    </svg>
  );
}

function AutoplayPopover({
  betOptions,
  settings,
  canSave,
  onChangeBet,
  onChangePlayCount,
  onChangeRiskProfile,
  onChangeCashoutMultiplier,
  onClose,
  onSave,
}: AutoplayPopoverProps) {
  return (
    <div className="autoplay-popover-shell">
      <button className="autoplay-popover__backdrop" type="button" aria-label="Close autoplay panel" onClick={onClose} />
      <div className="autoplay-popover" role="dialog" aria-modal="true" aria-label="Autoplay settings">
        <div className="autoplay-popover__pond" aria-hidden="true">
          <FrogToken variant="brown" mirrored className="autoplay-popover__frog autoplay-popover__frog--left" />
          <FrogToken variant="red" className="autoplay-popover__frog autoplay-popover__frog--right" />
        </div>

        <div className="autoplay-popover__header">
          <div>
            <span className="autoplay-popover__eyebrow">Autoplay</span>
            <h2>Set The Frog Going</h2>
          </div>
          <button className="autoplay-popover__close" type="button" onClick={onClose} aria-label="Close autoplay panel">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        <p className="autoplay-popover__summary">
          {formatBetChipValue(settings.betAmount)} • {settings.playCount} plays • {getAutoplayRiskLabel(settings.riskProfile)} • Cash out over {formatMultiplier(settings.cashoutMultiplier)}
        </p>

        <section className="autoplay-popover__section">
          <span className="autoplay-popover__label">Bet Value</span>
          <div className="autoplay-chip-grid autoplay-chip-grid--bet">
            {betOptions.map((betOption) => (
              <button
                key={`autoplay-bet-${betOption}`}
                type="button"
                className={`autoplay-chip ${settings.betAmount === betOption ? "autoplay-chip--selected" : ""}`}
                onClick={() => onChangeBet(betOption)}
              >
                {formatBetChipValue(betOption)}
              </button>
            ))}
          </div>
        </section>

        <section className="autoplay-popover__section">
          <span className="autoplay-popover__label">Autoplays</span>
          <div className="autoplay-chip-grid">
            {AUTOPLAY_COUNT_OPTIONS.map((playCount) => (
              <button
                key={`autoplay-count-${playCount}`}
                type="button"
                className={`autoplay-chip ${settings.playCount === playCount ? "autoplay-chip--selected" : ""}`}
                onClick={() => onChangePlayCount(playCount)}
              >
                {playCount}
              </button>
            ))}
          </div>
        </section>

        <section className="autoplay-popover__section">
          <span className="autoplay-popover__label">Risk Profile</span>
          <div className="autoplay-chip-grid autoplay-chip-grid--risk">
            {[CrashFrogRiskLevel.SAFE, CrashFrogRiskLevel.BALANCED, CrashFrogRiskLevel.RISKY, "MIXED" as const].map((riskProfile) => (
              <button
                key={`autoplay-risk-${riskProfile}`}
                type="button"
                className={`autoplay-chip autoplay-chip--${riskProfile.toLowerCase()} ${settings.riskProfile === riskProfile ? "autoplay-chip--selected" : ""}`}
                onClick={() => onChangeRiskProfile(riskProfile)}
              >
                {getAutoplayRiskLabel(riskProfile)}
              </button>
            ))}
          </div>
        </section>

        <section className="autoplay-popover__section">
          <div className="autoplay-popover__section-head">
            <span className="autoplay-popover__label">Auto Cashout</span>
            <label className="autoplay-popover__cashout-field">
              <span>Over</span>
              <input
                type="number"
                min={1.01}
                step={0.1}
                value={settings.cashoutMultiplier}
                onChange={(event) => onChangeCashoutMultiplier(clampAutoplayCashoutMultiplier(Number(event.target.value || 1.01)))}
              />
              <strong>x</strong>
            </label>
          </div>
          <div className="autoplay-chip-grid autoplay-chip-grid--cashout">
            {AUTOPLAY_CASHOUT_OPTIONS.map((cashoutMultiplier) => (
              <button
                key={`autoplay-cashout-${cashoutMultiplier}`}
                type="button"
                className={`autoplay-chip ${settings.cashoutMultiplier === cashoutMultiplier ? "autoplay-chip--selected" : ""}`}
                onClick={() => onChangeCashoutMultiplier(cashoutMultiplier)}
              >
                {formatMultiplier(cashoutMultiplier)}
              </button>
            ))}
          </div>
        </section>

        <div className="autoplay-popover__actions">
          <button className="cancel-button" type="button" onClick={onClose}>
            Close
          </button>
          <button className="main-action autoplay-popover__save" type="button" onClick={onSave} disabled={!canSave}>
            Save Setup
          </button>
        </div>
      </div>
    </div>
  );
}

function RoundResultPresentation({ tone, title, detail, onAcknowledge, isBusy }: RoundResultPresentationProps) {
  const [isClosing, setIsClosing] = useState(false);
  const autoCloseTimeoutRef = useRef<number | null>(null);
  const closeTimeoutRef = useRef<number | null>(null);
  const isCrashPresentation = tone === "crash";
  const crashWaterSploshCount = isCrashPresentation ? 6 : 0;
  const crashWaterDropCount = isCrashPresentation ? 10 : 0;
  const crashLilyPadSeeds = isCrashPresentation ? [11, 27, 35] : [];
  const burstShadowPath = isCrashPresentation
    ? "M150 154 C214 88 324 62 438 82 C554 102 642 168 666 258 C690 360 620 456 508 500 C392 546 244 536 174 454 C114 384 98 232 150 154 Z"
    : "M128 84 L236 78 L300 18 L386 84 L472 20 L534 96 L652 48 L644 156 L734 214 L656 294 L704 390 L582 396 L538 506 L448 448 L360 540 L294 444 L184 490 L174 376 L64 352 L132 258 L42 176 L146 150 Z";
  const burstShapePath = isCrashPresentation
    ? "M176 170 C232 118 328 96 430 112 C530 128 606 184 624 258 C642 336 592 414 496 452 C392 494 272 490 208 438 C152 392 138 250 176 170 Z"
    : "M140 92 L244 92 L306 42 L390 98 L474 46 L530 118 L636 82 L626 172 L700 222 L632 286 L676 374 L566 380 L526 476 L444 422 L366 504 L306 424 L206 460 L194 364 L98 340 L154 258 L72 190 L168 168 Z";
  const burstInkPathOne = isCrashPresentation ? "M228 198 C 292 174 376 176 430 204" : "M130 72 L154 36 L182 72";
  const burstInkPathTwo = isCrashPresentation ? "M438 212 C 500 190 560 206 592 242" : "M602 84 L634 40 L662 86";

  useEffect(() => {
    setIsClosing(false);

    if (!isBusy) {
      autoCloseTimeoutRef.current = window.setTimeout(() => {
        autoCloseTimeoutRef.current = null;
        setIsClosing(true);
        closeTimeoutRef.current = window.setTimeout(() => {
          closeTimeoutRef.current = null;
          void onAcknowledge();
        }, RESULT_PRESENTATION_CLOSE_MS);
      }, RESULT_PRESENTATION_HOLD_MS);
    }

    return () => {
      if (autoCloseTimeoutRef.current) {
        window.clearTimeout(autoCloseTimeoutRef.current);
        autoCloseTimeoutRef.current = null;
      }

      if (closeTimeoutRef.current) {
        window.clearTimeout(closeTimeoutRef.current);
        closeTimeoutRef.current = null;
      }
    };
  }, [detail, isBusy, onAcknowledge, title, tone]);

  return (
    <div className={`result-cinematic result-cinematic--${tone} ${isClosing ? "result-cinematic--closing" : ""}`}>
      <div className="result-cinematic__backdrop" aria-hidden="true" />
      <div className="result-cinematic__lights" aria-hidden="true">
        <span className="result-cinematic__light result-cinematic__light--one" />
        <span className="result-cinematic__light result-cinematic__light--two" />
        <span className="result-cinematic__light result-cinematic__light--three" />
      </div>
      {isCrashPresentation ? (
        <>
          <div className="result-cinematic__water-sploshes" aria-hidden="true">
            {Array.from({ length: crashWaterSploshCount }, (_, index) => (
              <span key={`crash-splosh-${index + 1}`} className="result-cinematic__water-splosh" />
            ))}
          </div>
          <div className="result-cinematic__water-drops" aria-hidden="true">
            {Array.from({ length: crashWaterDropCount }, (_, index) => (
              <span key={`crash-drop-${index + 1}`} className="result-cinematic__water-drop" />
            ))}
          </div>
          <div className="result-cinematic__lily-pads" aria-hidden="true">
            {crashLilyPadSeeds.map((seed) => (
              <CrashResultLilyPad key={`crash-lily-${seed}`} seed={seed} className="result-cinematic__lily-pad" />
            ))}
          </div>
        </>
      ) : null}
      <div className="result-cinematic__panel">
        <svg className="result-cinematic__burst" viewBox="0 0 760 560" aria-hidden="true" preserveAspectRatio="none">
          <path
            className="result-cinematic__burst-shadow"
            d={burstShadowPath}
          />
          <path
            className="result-cinematic__burst-shape"
            d={burstShapePath}
          />
          <path className="result-cinematic__burst-ink result-cinematic__burst-ink--one" d={burstInkPathOne} />
          <path className="result-cinematic__burst-ink result-cinematic__burst-ink--two" d={burstInkPathTwo} />
          <circle className="result-cinematic__burst-dot" cx={isCrashPresentation ? 224 : 186} cy={isCrashPresentation ? 396 : 426} r={isCrashPresentation ? 11 : 10} />
          <circle className="result-cinematic__burst-dot result-cinematic__burst-dot--small" cx={isCrashPresentation ? 566 : 590} cy={isCrashPresentation ? 366 : 432} r={isCrashPresentation ? 8 : 7} />
          <circle className="result-cinematic__burst-dot result-cinematic__burst-dot--tiny" cx={isCrashPresentation ? 514 : 536} cy={isCrashPresentation ? 184 : 132} r={isCrashPresentation ? 5.4 : 4.5} />
        </svg>

        <div className="result-cinematic__content">
          <div className="result-cinematic__headline">
            <h2>{title}</h2>
          </div>
          {detail ? <div className="result-cinematic__footer"><p>{detail}</p></div> : null}
        </div>

        <div className="result-cinematic__characters" aria-hidden="true">
          <div className="result-cinematic__frog result-cinematic__frog--left">
            <FrogToken
              variant={tone === "crash" ? "brown" : "red"}
              mirrored
              expression={isCrashPresentation ? "dizzy" : "default"}
              className="result-cinematic__frog-token"
            />
          </div>
          <div className="result-cinematic__frog result-cinematic__frog--hero">
            <FrogToken variant="green" expression={isCrashPresentation ? "dizzy" : "default"} className="result-cinematic__frog-token" />
          </div>
          <div className="result-cinematic__frog result-cinematic__frog--right">
            <FrogToken
              variant={tone === "crash" ? "red" : "brown"}
              expression={isCrashPresentation ? "dizzy" : "default"}
              className="result-cinematic__frog-token"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function App() {
  const [betAmount, setBetAmount] = useState(1);
  const [betConfig, setBetConfig] = useState<ResolvedBetConfiguration>({
    min: 1,
    max: 10000,
    step: 1,
    defaultBet: 1,
    isFixed: false,
  });
  const [balance, setBalance] = useState(0);
  const [debugDrawerOpen, setDebugDrawerOpen] = useState(false);
  const [riskConfig, setRiskConfig] = useState<CrashFrogRiskConfig>(() => loadStoredRiskConfig());
  const [draftRiskConfig, setDraftRiskConfig] = useState<CrashFrogRiskConfig>(() => loadStoredRiskConfig());
  const [debugAlwaysWin, setDebugAlwaysWin] = useState(() => loadStoredAlwaysWin());
  const [draftDebugAlwaysWin, setDraftDebugAlwaysWin] = useState(() => loadStoredAlwaysWin());
  const [debugValidationMessage, setDebugValidationMessage] = useState("");
  const [clientState, setClientState] = useState<CrashFrogClientState>({
    phase: CrashFrogPhase.IDLE,
    balance: 0,
  });
  const [jumps, setJumps] = useState<CrashFrogJumpUpdate[]>([]);
  const [frogPosition, setFrogPosition] = useState(START_FROG_POSITION);
  const [landingBubbles, setLandingBubbles] = useState<LandingBubble[]>([]);
  const [crashEffect, setCrashEffect] = useState<CrashEffect | null>(null);
  const [frogVisualState, setFrogVisualState] = useState<"idle" | "opening" | "jumping" | "crashing">("idle");
  const [cameraX, setCameraX] = useState(0);
  const [overlay, setOverlay] = useState("");
  const [subOverlay, setSubOverlay] = useState("");
  const [compactView, setCompactView] = useState(window.innerWidth < 900);
  const [isBusy, setIsBusy] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [gameLoaded, setGameLoaded] = useState(false);
  const [introOverlayDismissed, setIntroOverlayDismissed] = useState(false);
  const [pendingPadSelection, setPendingPadSelection] = useState<PendingPadSelection | null>(null);
  const [history, setHistory] = useState<number[]>([]);
  const [renderedColumnCount, setRenderedColumnCount] = useState(getInitialRenderedColumns());
  const [visualJumpPositions, setVisualJumpPositions] = useState<Record<number, PondPoint>>({});
  const [cashoutCinematic, setCashoutCinematic] = useState<CashoutCinematicState | null>(null);
  const [pendingAutoStart, setPendingAutoStart] = useState(false);
  const [pendingOpeningJump, setPendingOpeningJump] = useState(false);
  const [landingResponsePad, setLandingResponsePad] = useState<{ columnIndex: number; rowIndex: number } | null>(null);
  const [ambientPeekFrog, setAmbientPeekFrog] = useState<AmbientPeekFrogState | null>(null);
  const [ambientMoment, setAmbientMoment] = useState<AmbientMomentState | null>(null);
  const [maxWinCelebration, setMaxWinCelebration] = useState<FinalBankCelebrationState | null>(null);
  const [isReturnAnimating, setIsReturnAnimating] = useState(false);
  const [musicEnabled, setMusicEnabled] = useState(true);
  const [autoplayPanelOpen, setAutoplayPanelOpen] = useState(false);
  const [autoplaySettings, setAutoplaySettings] = useState<AutoplaySettings>({
    betAmount: 1,
    playCount: AUTOPLAY_COUNT_OPTIONS[1],
    riskProfile: CrashFrogRiskLevel.BALANCED,
    cashoutMultiplier: AUTOPLAY_CASHOUT_OPTIONS[1],
  });
  const [autoplayRuntime, setAutoplayRuntime] = useState<AutoplayRuntimeState>({
    active: false,
    remaining: 0,
    settings: null,
  });

  const stepTimerRef = useRef<number | null>(null);
  const landingBubbleIdRef = useRef(0);
  const landingResponseTimeoutRef = useRef<number | null>(null);
  const bubbleTimeoutsRef = useRef<number[]>([]);
  const frogAnimationTimeoutRef = useRef<number | null>(null);
  const maxWinSequenceTimeoutsRef = useRef<number[]>([]);
  const visualJumpPositionsRef = useRef<Record<number, PondPoint>>({});
  const ambientPeekSpawnTimeoutRef = useRef<number | null>(null);
  const ambientPeekClearTimeoutRef = useRef<number | null>(null);
  const ambientMomentSpawnTimeoutRef = useRef<number | null>(null);
  const ambientMomentClearTimeoutRef = useRef<number | null>(null);
  const musicEngineRef = useRef<MusicEngine | null>(null);
  const musicSuspendTimeoutRef = useRef<number | null>(null);
  const pendingPlatformNetPositionFlushRef = useRef(false);
  const loadingTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const handleResize = () => {
      setCompactView(window.innerWidth < 900);
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    setAutoplaySettings((currentSettings) => ({
      ...currentSettings,
      betAmount: currentSettings.betAmount === betAmount || currentSettings.betAmount <= 0 ? betAmount : currentSettings.betAmount,
    }));
  }, [betAmount]);

  useEffect(() => {
    if (loadingProgress > 0) {
      window.pgc?.lifecycle?.LoadProgress(loadingProgress);
    }

    if (loadingProgress >= 100 && gameLoaded) {
      if (loadingTimerRef.current) {
        window.clearInterval(loadingTimerRef.current);
        loadingTimerRef.current = null;
      }

      window.pgc?.lifecycle?.LoadComplete();
    }
  }, [gameLoaded, loadingProgress]);

  const advanceLoadingProgress = (targetProgress: number) => {
    setLoadingProgress((currentProgress) => Math.max(currentProgress, Math.min(100, targetProgress)));
  };

  const clearLoadingTimer = () => {
    if (loadingTimerRef.current) {
      window.clearInterval(loadingTimerRef.current);
      loadingTimerRef.current = null;
    }
  };

  const beginLoadingProgress = () => {
    clearLoadingTimer();

    advanceLoadingProgress(12);

    loadingTimerRef.current = window.setInterval(() => {
      setLoadingProgress((currentProgress) => {
        if (currentProgress >= 68) {
          clearLoadingTimer();

          return currentProgress;
        }

        return Math.min(68, currentProgress + 8);
      });
    }, 120);
  };

  const finishLoadingProgress = () => {
    clearLoadingTimer();
    advanceLoadingProgress(72);

    loadingTimerRef.current = window.setInterval(() => {
      setLoadingProgress((currentProgress) => {
        if (currentProgress >= 100) {
          clearLoadingTimer();
          return 100;
        }

        return Math.min(100, currentProgress + 12);
      });
    }, 120);
  };

  useEffect(() => {
    if (betAmount === autoplaySettings.betAmount) {
      return;
    }

    if (autoplayPanelOpen) {
      return;
    }

    setAutoplaySettings((currentSettings) => ({
      ...currentSettings,
      betAmount,
    }));
  }, [autoplayPanelOpen, autoplaySettings.betAmount, betAmount]);

  useEffect(() => {
    return () => {
      clearLoadingTimer();
      if (stepTimerRef.current) {
        window.clearTimeout(stepTimerRef.current);
      }
      bubbleTimeoutsRef.current.forEach((timeoutId) => window.clearTimeout(timeoutId));
      if (frogAnimationTimeoutRef.current) {
        window.clearTimeout(frogAnimationTimeoutRef.current);
      }
      maxWinSequenceTimeoutsRef.current.forEach((timeoutId) => window.clearTimeout(timeoutId));
      if (ambientPeekSpawnTimeoutRef.current) {
        window.clearTimeout(ambientPeekSpawnTimeoutRef.current);
      }
      if (ambientPeekClearTimeoutRef.current) {
        window.clearTimeout(ambientPeekClearTimeoutRef.current);
      }
      if (ambientMomentSpawnTimeoutRef.current) {
        window.clearTimeout(ambientMomentSpawnTimeoutRef.current);
      }
      if (ambientMomentClearTimeoutRef.current) {
        window.clearTimeout(ambientMomentClearTimeoutRef.current);
      }
      if (musicSuspendTimeoutRef.current) {
        window.clearTimeout(musicSuspendTimeoutRef.current);
      }
      if (musicEngineRef.current) {
        stopMusicScheduler(musicEngineRef.current);
        void musicEngineRef.current.context.close();
        musicEngineRef.current = null;
      }
    };
  }, []);

  const ensureMusicPlaying = async (force = false) => {
    if (!force && !musicEnabled) {
      return;
    }

    if (musicSuspendTimeoutRef.current) {
      window.clearTimeout(musicSuspendTimeoutRef.current);
      musicSuspendTimeoutRef.current = null;
    }

    let engine = musicEngineRef.current;

    if (!engine) {
      engine = createMusicEngine();
      if (!engine) {
        return;
      }
      musicEngineRef.current = engine;
    }

    if (engine.context.state === "suspended") {
      await engine.context.resume();
    }

    startMusicScheduler(engine);
    engine.masterGain.gain.cancelScheduledValues(engine.context.currentTime);
    engine.masterGain.gain.setValueAtTime(Math.max(0.0001, engine.masterGain.gain.value), engine.context.currentTime);
    engine.masterGain.gain.linearRampToValueAtTime(MUSIC_MASTER_GAIN, engine.context.currentTime + 0.4);
  };

  const pauseMusic = () => {
    const engine = musicEngineRef.current;

    if (!engine) {
      return;
    }

    if (musicSuspendTimeoutRef.current) {
      window.clearTimeout(musicSuspendTimeoutRef.current);
    }

    engine.masterGain.gain.cancelScheduledValues(engine.context.currentTime);
    engine.masterGain.gain.setValueAtTime(Math.max(0.0001, engine.masterGain.gain.value), engine.context.currentTime);
    engine.masterGain.gain.linearRampToValueAtTime(0.0001, engine.context.currentTime + 0.28);

    musicSuspendTimeoutRef.current = window.setTimeout(() => {
      const currentEngine = musicEngineRef.current;
      if (!currentEngine) {
        return;
      }

      stopMusicScheduler(currentEngine);
      void currentEngine.context.suspend();
      musicSuspendTimeoutRef.current = null;
    }, 320);
  };

  const clearMaxWinSequenceTimeouts = () => {
    maxWinSequenceTimeoutsRef.current.forEach((timeoutId) => window.clearTimeout(timeoutId));
    maxWinSequenceTimeoutsRef.current = [];
  };

  const playSoundEffect = async (effect: "jump" | "cashout" | "crash" | "celebrate") => {
    let engine = musicEngineRef.current;

    if (!engine) {
      engine = createMusicEngine();
      if (!engine) {
        return;
      }
      musicEngineRef.current = engine;
    }

    if (engine.context.state === "suspended") {
      try {
        await engine.context.resume();
      } catch {
        return;
      }
    }

    if (effect === "jump") {
      playJumpSound(engine);
      return;
    }

    if (effect === "cashout") {
      playCashoutSound(engine);
      return;
    }

    if (effect === "celebrate") {
      playCelebrateSound(engine);
      return;
    }

    playCrashSound(engine);
  };

  useEffect(() => {
    if (!musicEnabled) {
      pauseMusic();
      return;
    }

    const unlockMusic = () => {
      void ensureMusicPlaying();
    };

    window.addEventListener("pointerdown", unlockMusic, { once: true });
    window.addEventListener("keydown", unlockMusic, { once: true });

    return () => {
      window.removeEventListener("pointerdown", unlockMusic);
      window.removeEventListener("keydown", unlockMusic);
    };
  }, [musicEnabled]);

  const canConfigureAutoplay = clientState.phase === CrashFrogPhase.IDLE && !isBusy && !isReturnAnimating && !maxWinCelebration;
  const isAutoplayActive = autoplayRuntime.active && autoplayRuntime.settings != null;
  const autoplayButtonEnabled = isAutoplayActive || canConfigureAutoplay;

  useEffect(() => {
    if (!canConfigureAutoplay && autoplayPanelOpen) {
      setAutoplayPanelOpen(false);
    }
  }, [autoplayPanelOpen, canConfigureAutoplay]);

  const stopAutoplay = (showToast = true) => {
    clearPendingStepTimer();
    setAutoplayRuntime({
      active: false,
      remaining: 0,
      settings: null,
    });
    publishPlatformAutoplayStatus(false);

    if (showToast) {
      toast.info("Autoplay stopped.");
    }
  };

  const resolveAutoplayRiskLevel = (riskProfile: CrashFrogRiskLevel | "MIXED", nextJumpIndex: number): CrashFrogRiskLevel => {
    if (riskProfile !== "MIXED") {
      return riskProfile;
    }

    const riskLevels = [CrashFrogRiskLevel.SAFE, CrashFrogRiskLevel.BALANCED, CrashFrogRiskLevel.RISKY];
    const mixedHopIndex = Math.max(0, nextJumpIndex);
    return riskLevels[mixedHopIndex % riskLevels.length] ?? CrashFrogRiskLevel.BALANCED;
  };

  useEffect(() => {
    if (!gameLoaded) {
      return;
    }

    const clearAmbientPeekTimeouts = () => {
      if (ambientPeekSpawnTimeoutRef.current) {
        window.clearTimeout(ambientPeekSpawnTimeoutRef.current);
        ambientPeekSpawnTimeoutRef.current = null;
      }

      if (ambientPeekClearTimeoutRef.current) {
        window.clearTimeout(ambientPeekClearTimeoutRef.current);
        ambientPeekClearTimeoutRef.current = null;
      }
    };

    const scheduleNextPeek = () => {
      ambientPeekSpawnTimeoutRef.current = window.setTimeout(() => {
        const nextPeek = createAmbientPeekFrog(getPondWidth(renderedColumnCount));
        setAmbientPeekFrog(nextPeek);
        ambientPeekSpawnTimeoutRef.current = null;

        ambientPeekClearTimeoutRef.current = window.setTimeout(() => {
          setAmbientPeekFrog(null);
          ambientPeekClearTimeoutRef.current = null;
          scheduleNextPeek();
        }, nextPeek.durationMs);
      }, Math.round(getRandomBetween(2600, 6200)));
    };

    clearAmbientPeekTimeouts();
    setAmbientPeekFrog(null);
    scheduleNextPeek();

    return () => {
      clearAmbientPeekTimeouts();
      setAmbientPeekFrog(null);
    };
  }, [gameLoaded, renderedColumnCount]);

  useEffect(() => {
    if (!gameLoaded) {
      return;
    }

    const clearAmbientMomentTimeouts = () => {
      if (ambientMomentSpawnTimeoutRef.current) {
        window.clearTimeout(ambientMomentSpawnTimeoutRef.current);
        ambientMomentSpawnTimeoutRef.current = null;
      }

      if (ambientMomentClearTimeoutRef.current) {
        window.clearTimeout(ambientMomentClearTimeoutRef.current);
        ambientMomentClearTimeoutRef.current = null;
      }
    };

    const scheduleNextMoment = () => {
      ambientMomentSpawnTimeoutRef.current = window.setTimeout(() => {
        const nextMoment = createAmbientMoment(getPondWidth(renderedColumnCount));
        setAmbientMoment(nextMoment);
        ambientMomentSpawnTimeoutRef.current = null;

        ambientMomentClearTimeoutRef.current = window.setTimeout(() => {
          setAmbientMoment(null);
          ambientMomentClearTimeoutRef.current = null;
          scheduleNextMoment();
        }, nextMoment.durationMs);
      }, Math.round(getRandomBetween(3400, 7600)));
    };

    clearAmbientMomentTimeouts();
    setAmbientMoment(null);
    scheduleNextMoment();

    return () => {
      clearAmbientMomentTimeouts();
      setAmbientMoment(null);
    };
  }, [gameLoaded, renderedColumnCount]);

  const clearPendingStepTimer = () => {
    if (stepTimerRef.current) {
      window.clearTimeout(stepTimerRef.current);
      stepTimerRef.current = null;
    }
  };

  const scheduleMaxWinSequenceStep = (callback: () => void, delayMs: number) => {
    const timeoutId = window.setTimeout(() => {
      maxWinSequenceTimeoutsRef.current = maxWinSequenceTimeoutsRef.current.filter((entry) => entry !== timeoutId);
      callback();
    }, delayMs);

    maxWinSequenceTimeoutsRef.current.push(timeoutId);
  };

  const initialiseClient = (gameClientConfig: GameConfiguration) => {
    const nextConfig = getBetConfiguration(gameClientConfig);

    setBetConfig(nextConfig);
    setBetAmount(nextConfig.defaultBet);
    beginLoadingProgress();
  };

  const platformReady = () => {
    setGameLoaded(true);
    advanceLoadingProgress(72);
    void sendAction({ action: CrashFrogAction.INITIALISE });
  };

  const interruptRequest = async (_interruptReason: InterruptReason): Promise<boolean> => true;
  const resume = (_interruptReason: InterruptReason, _resolution: Resolution) => {};

  useEffect(() => {
    window.gameClient = {
      lifecycle: {
        Initialise: initialiseClient,
        PlatformReady: platformReady,
        InterruptRequest: interruptRequest,
        Resume: resume,
      },
    };
  }, []);

  useEffect(() => {
    if (debugDrawerOpen) {
      setDraftRiskConfig(riskConfig);
      setDraftDebugAlwaysWin(debugAlwaysWin);
      setDebugValidationMessage("");
    }
  }, [debugAlwaysWin, debugDrawerOpen, riskConfig]);

  useEffect(() => {
    if (clientState.phase !== CrashFrogPhase.BET_PLACED || !pendingAutoStart || isBusy) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setPendingAutoStart(false);
      void sendAction({
        action: CrashFrogAction.START_GAME,
        tuning: {
          riskConfig,
          debugAlwaysWin,
        },
      });
    }, AUTO_ACTION_DELAY_MS);

    return () => window.clearTimeout(timeoutId);
  }, [clientState.phase, debugAlwaysWin, isBusy, pendingAutoStart, riskConfig]);

  useEffect(() => {
    if (
      clientState.phase !== CrashFrogPhase.RUNNING ||
      clientState.currentJumpIndex !== -1 ||
      !pendingOpeningJump ||
      isBusy ||
      frogVisualState !== "idle"
    ) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      if (frogAnimationTimeoutRef.current) {
        window.clearTimeout(frogAnimationTimeoutRef.current);
      }

      setFrogVisualState("opening");
      setFrogPosition(START_LILY_POSITION);
      setCameraX(getCameraXForPosition(START_LILY_POSITION.x, getPondWidth(renderedColumnCount)));

      frogAnimationTimeoutRef.current = window.setTimeout(() => {
        setFrogVisualState("idle");
        setPendingOpeningJump(false);
        frogAnimationTimeoutRef.current = null;
      });
    }, AUTO_ACTION_DELAY_MS);

    return () => window.clearTimeout(timeoutId);
  }, [clientState, frogVisualState, isBusy, pendingOpeningJump, renderedColumnCount]);

  const resetRoundVisuals = () => {
    bubbleTimeoutsRef.current.forEach((timeoutId) => window.clearTimeout(timeoutId));
    bubbleTimeoutsRef.current = [];
    clearMaxWinSequenceTimeouts();
    if (landingResponseTimeoutRef.current) {
      window.clearTimeout(landingResponseTimeoutRef.current);
      landingResponseTimeoutRef.current = null;
    }
    if (frogAnimationTimeoutRef.current) {
      window.clearTimeout(frogAnimationTimeoutRef.current);
      frogAnimationTimeoutRef.current = null;
    }
    setJumps([]);
    setLandingBubbles([]);
    setCrashEffect(null);
    setCashoutCinematic(null);
    setLandingResponsePad(null);
    setMaxWinCelebration(null);
    setIsReturnAnimating(false);
    setRenderedColumnCount(getInitialRenderedColumns());
    setFrogVisualState("idle");
    setFrogPosition(START_FROG_POSITION);
    visualJumpPositionsRef.current = {};
    setVisualJumpPositions({});
    setCameraX(0);
    setOverlay("");
    setSubOverlay("");
    setPendingPadSelection(null);
    setPendingAutoStart(false);
    setPendingOpeningJump(false);
  };

  const normalizeJumpForDisplay = (jump: CrashFrogJumpUpdate): CrashFrogJumpUpdate => {
    if (pendingPadSelection && pendingPadSelection.jumpIndex === jump.jumpIndex) {
      const resolvedColumnIndex = Number.isInteger(jump.gridPosition?.columnIndex)
        ? jump.gridPosition.columnIndex
        : pendingPadSelection.jumpIndex;

      return {
        ...jump,
        gridPosition: {
          columnIndex: resolvedColumnIndex,
          rowIndex: pendingPadSelection.rowIndex,
        },
        target: getPadPosition(resolvedColumnIndex, pendingPadSelection.rowIndex),
      };
    }

    if (
      Number.isInteger(jump.gridPosition?.columnIndex) &&
      Number.isInteger(jump.gridPosition?.rowIndex) &&
      hasPadAt(jump.gridPosition.columnIndex, jump.gridPosition.rowIndex)
    ) {
      return {
        ...jump,
        target: getPadPosition(jump.gridPosition.columnIndex, jump.gridPosition.rowIndex),
      };
    }

    return jump;
  };

  const resolveJumpDisplayPosition = (jump: CrashFrogJumpUpdate): PondPoint => {
    const existingPosition = visualJumpPositionsRef.current[jump.jumpIndex];

    if (existingPosition) {
      return existingPosition;
    }

    const nextPosition = buildVisualJumpPosition(jump);
    const updatedPositions = {
      ...visualJumpPositionsRef.current,
      [jump.jumpIndex]: nextPosition,
    };

    visualJumpPositionsRef.current = updatedPositions;
    setVisualJumpPositions(updatedPositions);
    setRenderedColumnCount((currentCount) => Math.max(currentCount, getInitialRenderedColumns() + jump.jumpIndex + 1));

    return nextPosition;
  };

  const animateFrogToPosition = (
    nextPosition: PondPoint,
    durationMs: number,
    soundEffect: "jump" | "celebrate" = "jump",
    onComplete?: () => void,
  ) => {
    if (frogAnimationTimeoutRef.current) {
      window.clearTimeout(frogAnimationTimeoutRef.current);
    }

    void playSoundEffect(soundEffect);
    setFrogVisualState("jumping");
    setFrogPosition(nextPosition);
    setCameraX(getCameraXForPosition(nextPosition.x, getPondWidth(renderedColumnCount)));

    frogAnimationTimeoutRef.current = window.setTimeout(() => {
      setFrogVisualState("idle");
      onComplete?.();
      frogAnimationTimeoutRef.current = null;
    }, durationMs);
  };

  const animateJumpOutcome = (
    jump: CrashFrogJumpUpdate,
    onLand?: (resolvedJump: CrashFrogJumpUpdate, displayPosition: { x: number; y: number }) => void,
  ) => {
    const displayPosition = resolveJumpDisplayPosition(jump);

    animateFrogToPosition(displayPosition, FROG_JUMP_DURATION_MS, "jump", () => {
      onLand?.(jump, displayPosition);
    });
  };

  const animateFrogToPositionAsync = (
    nextPosition: PondPoint,
    durationMs: number,
    soundEffect: "jump" | "celebrate" = "jump",
  ) =>
    new Promise<void>((resolve) => {
      animateFrogToPosition(nextPosition, durationMs, soundEffect, resolve);
    });

  const waitForNextPaint = () =>
    new Promise<void>((resolve) => {
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          resolve();
        });
      });
    });

  const waitForDelay = (delayMs: number) =>
    new Promise<void>((resolve) => {
      window.setTimeout(resolve, delayMs);
    });

  const isSamePoint = (left: PondPoint, right: PondPoint) => Math.abs(left.x - right.x) < 1 && Math.abs(left.y - right.y) < 1;

  const clearReturnedJump = (jumpIndex: number) => {
    setJumps((currentJumps) => currentJumps.filter((jump) => jump.jumpIndex !== jumpIndex));

    const updatedPositions = { ...visualJumpPositionsRef.current };
    delete updatedPositions[jumpIndex];
    visualJumpPositionsRef.current = updatedPositions;
    setVisualJumpPositions(updatedPositions);
  };

  const animateReturnToStart = async (options?: { reenterFromWater?: boolean }) => {
    if (jumps.length === 0) {
      return;
    }

    const returnJumps = [...jumps];
    const latestJump = returnJumps[returnJumps.length - 1];
    const latestJumpPosition =
      visualJumpPositionsRef.current[latestJump.jumpIndex] ??
      getForwardPadPosition(latestJump.jumpIndex, latestJump.gridPosition?.rowIndex ?? getFallbackRowIndex(latestJump.jumpIndex));

    setIsReturnAnimating(true);

    if (options?.reenterFromWater) {
      setCrashEffect(null);
      setFrogVisualState("idle");
      const waterExitPosition = {
        x: latestJumpPosition.x,
        y: latestJumpPosition.y + 54,
      };

      setFrogPosition(waterExitPosition);
      setCameraX(getCameraXForPosition(latestJumpPosition.x, getPondWidth(renderedColumnCount)));
      await waitForNextPaint();
      await waitForDelay(120);
      await animateFrogToPositionAsync(latestJumpPosition, FROG_JUMP_DURATION_MS);
      clearReturnedJump(latestJump.jumpIndex);
    } else if (isSamePoint(frogPosition, latestJumpPosition)) {
      clearReturnedJump(latestJump.jumpIndex);
    } else {
      await animateFrogToPositionAsync(latestJumpPosition, FROG_JUMP_DURATION_MS);
      void playSoundEffect("jump");
      clearReturnedJump(latestJump.jumpIndex);
    }

    for (let jumpIndex = returnJumps.length - 1; jumpIndex > 0; jumpIndex -= 1) {
      const previousJump = returnJumps[jumpIndex - 1];
      const previousPosition =
        visualJumpPositionsRef.current[previousJump.jumpIndex] ??
        getForwardPadPosition(previousJump.jumpIndex, previousJump.gridPosition?.rowIndex ?? getFallbackRowIndex(previousJump.jumpIndex));

      await animateFrogToPositionAsync(previousPosition, FROG_JUMP_DURATION_MS);
      void playSoundEffect("jump");
      clearReturnedJump(previousJump.jumpIndex);
    }

    await animateFrogToPositionAsync(START_LILY_POSITION, FROG_JUMP_DURATION_MS);
    void playSoundEffect("jump");

    setIsReturnAnimating(false);
  };

  const triggerMaxWinCelebration = (finalMultiplier: number, winAmount: number) => {
    clearMaxWinSequenceTimeouts();
    setOverlay("");
    setSubOverlay("");
    setMaxWinCelebration({
      finalMultiplier,
      winAmount,
      stage: "launch",
    });

    scheduleMaxWinSequenceStep(() => {
      const finalBankPosition = getFinalBankPosition(renderedColumnCount);

      animateFrogToPosition(finalBankPosition, 520, "jump", () => {
        setMaxWinCelebration({
          finalMultiplier,
          winAmount,
          stage: "celebrating",
        });
        void playSoundEffect("celebrate");

        scheduleMaxWinSequenceStep(() => {
          void playSoundEffect("celebrate");
        }, MAX_WIN_CHEER_ECHO_MS);

        scheduleMaxWinSequenceStep(() => {
          setOverlay("MAX WIN");
          setSubOverlay(`Made it across at ${formatMultiplier(finalMultiplier)}`);
        }, MAX_WIN_BANK_CELEBRATION_MS);
      });
    }, MAX_WIN_BANK_JUMP_DELAY_MS);
  };

  const triggerCrashSequence = (jump: CrashFrogJumpUpdate, position: { x: number; y: number }) => {
    const revealOriginX = Math.min(94, Math.max(6, ((position.x - cameraX) / CAMERA_WIDTH) * 100));
    const revealOriginY = Math.min(92, Math.max(8, (position.y / POND_HEIGHT) * 100));
    setCameraX(getCameraXForPosition(position.x, getPondWidth(renderedColumnCount)));
    setOverlay("");
    setSubOverlay("");
    void playSoundEffect("crash");

    setCrashEffect({
      id: Date.now(),
      jumpIndex: jump.jumpIndex,
      columnIndex: jump.gridPosition?.columnIndex ?? jump.jumpIndex,
      rowIndex: jump.gridPosition?.rowIndex ?? getFallbackRowIndex(jump.jumpIndex),
      x: position.x,
      y: position.y,
      displayMultiplier: jump.multiplier,
      riskLevel: jump.riskLevel,
      revealOriginX,
      revealOriginY,
    });
    setFrogVisualState("crashing");
    setOverlay("CRASHED");
    setSubOverlay("");
  };

  const showLandingBubble = (jump: CrashFrogJumpUpdate) => {
    const position =
      visualJumpPositionsRef.current[jump.jumpIndex] ??
      getForwardPadPosition(jump.jumpIndex, jump.gridPosition?.rowIndex ?? getFallbackRowIndex(jump.jumpIndex));
    const bubble: LandingBubble = {
      id: landingBubbleIdRef.current,
      x: position.x,
      y: position.y - 38,
      label: formatMultiplier(jump.multiplier),
      tone: getBubbleTone(jump),
    };

    landingBubbleIdRef.current += 1;
    setLandingBubbles((currentBubbles) => [...currentBubbles.slice(-5), bubble]);

    const timeoutId = window.setTimeout(() => {
      setLandingBubbles((currentBubbles) => currentBubbles.filter((entry) => entry.id !== bubble.id));
      bubbleTimeoutsRef.current = bubbleTimeoutsRef.current.filter((entry) => entry !== timeoutId);
    }, 1600);

    bubbleTimeoutsRef.current.push(timeoutId);
  };

  const triggerLandingResponse = (jump: CrashFrogJumpUpdate) => {
    if (!Number.isInteger(jump.gridPosition?.columnIndex) || !Number.isInteger(jump.gridPosition?.rowIndex)) {
      return;
    }

    if (landingResponseTimeoutRef.current) {
      window.clearTimeout(landingResponseTimeoutRef.current);
    }

    setLandingResponsePad({
      columnIndex: jump.gridPosition.columnIndex,
      rowIndex: jump.gridPosition.rowIndex,
    });

    landingResponseTimeoutRef.current = window.setTimeout(() => {
      setLandingResponsePad(null);
      landingResponseTimeoutRef.current = null;
    }, 900);
  };

  const applyStateResponse = (payload: CrashFrogEngineResponse, credits: number, win: number) => {
    if (payload.kind === "initialise") {
      clearPendingStepTimer();
      resetRoundVisuals();
      setBalance(credits);
      setClientState({ phase: CrashFrogPhase.IDLE, balance: credits });
      finishLoadingProgress();
      publishPlatformBalance(credits);
      publishPlatformGameStatus("gameIdle");

      if (pendingPlatformNetPositionFlushRef.current) {
        publishPlatformGameStatus("gameAnimationCompleted");
        pendingPlatformNetPositionFlushRef.current = false;
      }

      return;
    }

    if (payload.kind === "placeBet" && payload.state) {
      clearPendingStepTimer();
      setBalance(credits);
      setCashoutCinematic(null);
      setPendingAutoStart(true);
      setAutoplayRuntime((currentRuntime) => {
        if (!currentRuntime.active) {
          return currentRuntime;
        }

        return {
          ...currentRuntime,
          remaining: Math.max(0, currentRuntime.remaining - 1),
        };
      });
      setClientState({
        phase: CrashFrogPhase.BET_PLACED,
        balance: credits,
        betAmount: payload.state.betAmount ? fromMilliunits(payload.state.betAmount) : betAmount,
        canCancel: true,
      });
      publishPlatformBalance(credits);
      return;
    }

    if (payload.kind === "startGame" && payload.state) {
      clearPendingStepTimer();
      resetRoundVisuals();
      setBalance(credits);
      setRiskConfig(payload.state.riskConfig ?? riskConfig);
      setCashoutCinematic(null);
      setFrogPosition(START_FROG_POSITION);
      setFrogVisualState("idle");
      setCameraX(0);
      setPendingOpeningJump(true);
      setClientState({
        phase: CrashFrogPhase.RUNNING,
        balance: credits,
        betAmount: payload.state.betAmount ? fromMilliunits(payload.state.betAmount) : betAmount,
        currentJumpIndex: payload.state.currentJumpIndex ?? -1,
        currentRowIndex: payload.state.currentRowIndex ?? BOARD_START_ROW_INDEX,
        currentMultiplier: payload.state.currentMultiplier ?? 1,
        totalJumpCount: payload.state.totalJumpCount ?? BOARD_TOTAL_COLUMNS,
        firstChoiceComplete: payload.state.firstChoiceComplete ?? false,
        cashoutUnlocked: payload.state.cashoutUnlocked ?? false,
        riskConfig: payload.state.riskConfig ?? riskConfig,
        hasCashedOut: false,
      });
      publishPlatformBalance(credits);
      publishPlatformGameStatus("gameActive");
      return;
    }

    if (payload.kind === "cashout") {
      void playSoundEffect("cashout");
    }

    if (payload.kind === "step" && payload.state && payload.jump) {
      const resolvedJump = normalizeJumpForDisplay(payload.jump as CrashFrogJumpUpdate);
      setBalance(credits);
      setRiskConfig(payload.state.riskConfig ?? riskConfig);
      setJumps((currentJumps) => [...currentJumps, resolvedJump]);
      animateJumpOutcome(resolvedJump, (landedJump) => {
        triggerLandingResponse(landedJump);
        showLandingBubble(landedJump);
      });
      setPendingPadSelection(null);
      setClientState({
        phase: CrashFrogPhase.RUNNING,
        balance: credits,
        betAmount: payload.state.betAmount ? fromMilliunits(payload.state.betAmount) : betAmount,
        currentJumpIndex: payload.state.currentJumpIndex ?? 0,
        currentRowIndex: payload.state.currentRowIndex ?? resolvedJump.gridPosition?.rowIndex ?? BOARD_START_ROW_INDEX,
        currentMultiplier: payload.state.currentMultiplier ?? 1,
        totalJumpCount: payload.state.totalJumpCount ?? BOARD_TOTAL_COLUMNS,
        firstChoiceComplete: payload.state.firstChoiceComplete ?? true,
        cashoutUnlocked: payload.state.cashoutUnlocked ?? true,
        riskConfig: payload.state.riskConfig ?? riskConfig,
        latestJump: resolvedJump,
        hasCashedOut: false,
      });
      publishPlatformBalance(credits);
      return;
    }

    if (payload.kind === "cashout" || payload.kind === "crash" || payload.kind === "maxWin") {
      clearPendingStepTimer();
      setBalance(credits);

      if (payload.kind !== "crash") {
        const finalMultiplier = payload.settlement?.finalMultiplier;

        if (finalMultiplier == null) {
          return;
        }

        setHistory((currentHistory) => [finalMultiplier, ...currentHistory].slice(0, 8));
        setClientState({
          phase: payload.settlement.phase,
          finalMultiplier,
          winAmount: win || payload.settlement.winAmount,
          balance: credits,
        });
      }

      if (payload.kind === "cashout") {
        const cashoutMultiplier = payload.settlement?.finalMultiplier ?? 1;
        const settledWinAmount = win || payload.settlement.winAmount || 0;
        const settledStakeAmount = resolveSettledStakeMilliunits(clientState, betAmount);

        setOverlay("");
        setSubOverlay("");
        setFrogVisualState("idle");
        setMaxWinCelebration(null);
        setPendingPadSelection(null);
        setPendingOpeningJump(false);
        setCashoutCinematic({
          finalMultiplier: cashoutMultiplier,
          winAmount: settledWinAmount,
        });
        publishPlatformBalance(credits);
        publishPlatformStake(settledStakeAmount);
        publishPlatformWin(settledWinAmount);
      }

      if (payload.kind === "crash") {
        const crashDisplayMultiplier = payload.jump?.multiplier ?? (clientState.phase === CrashFrogPhase.RUNNING ? clientState.currentMultiplier : 1);
        const settledStakeAmount = resolveSettledStakeMilliunits(clientState, betAmount);

        setClientState({
          phase: CrashFrogPhase.CRASHED,
          finalMultiplier: crashDisplayMultiplier,
          winAmount: 0,
          balance: credits,
        });
        setCashoutCinematic(null);
        setMaxWinCelebration(null);
        if (payload.jump) {
          const resolvedJump = normalizeJumpForDisplay(payload.jump as CrashFrogJumpUpdate);
          setJumps((currentJumps) => [...currentJumps, resolvedJump]);
          animateJumpOutcome(resolvedJump, (landedJump, displayPosition) => {
            triggerCrashSequence(landedJump, displayPosition);
          });
        } else {
          triggerCrashSequence(
            {
              jumpIndex: clientState.phase === CrashFrogPhase.RUNNING ? clientState.currentJumpIndex : 0,
              multiplier: crashDisplayMultiplier,
              gridPosition: {
                columnIndex: clientState.phase === CrashFrogPhase.RUNNING ? clientState.currentJumpIndex : 0,
                rowIndex: clientState.phase === CrashFrogPhase.RUNNING ? clientState.currentRowIndex : BOARD_START_ROW_INDEX,
              },
              riskLevel: CrashFrogRiskLevel.BALANCED,
              survivalChance: 0,
              willCrash: true,
              isFinalJump: false,
              target: frogPosition,
            } as CrashFrogJumpUpdate,
            frogPosition,
          );
        }
        setPendingOpeningJump(false);
        setPendingPadSelection(null);
        publishPlatformBalance(credits);
        publishPlatformStake(settledStakeAmount);
        publishPlatformWin(0);
      }

      if (payload.kind === "maxWin") {
        setCashoutCinematic(null);
        const finalMultiplier = payload.settlement?.finalMultiplier ?? 1;
        const finalWinAmount = win || payload.settlement?.winAmount || 0;
        const settledStakeAmount = resolveSettledStakeMilliunits(clientState, betAmount);
        if (payload.jump) {
          const resolvedJump = normalizeJumpForDisplay(payload.jump as CrashFrogJumpUpdate);
          setJumps((currentJumps) => [...currentJumps, resolvedJump]);
          animateJumpOutcome(resolvedJump, (landedJump) => {
            triggerLandingResponse(landedJump);
            showLandingBubble(landedJump);
            triggerMaxWinCelebration(finalMultiplier ?? landedJump.multiplier, finalWinAmount);
          });
        } else {
          setFrogVisualState("idle");
          triggerMaxWinCelebration(finalMultiplier, finalWinAmount);
        }
        setPendingOpeningJump(false);
        setPendingPadSelection(null);
        publishPlatformBalance(credits);
        publishPlatformStake(settledStakeAmount);
        publishPlatformWin(finalWinAmount);
      }
    }
  };

  const sendAction = async (request: Record<string, unknown>): Promise<CrashFrogEngineResponse | null> => {
    if (!window.pgc?.comm?.SendGameRequest || isBusy) {
      return null;
    }

    setIsBusy(true);

    try {
      const response = await window.pgc.comm.SendGameRequest(request);
      const { payload, credits, win } = parseEnvelopeResponse(response);

      if (!payload) {
        throw new Error("Missing payload in CrashFrog response.");
      }

      applyStateResponse(payload, credits, win);
      return payload;
    } catch (error) {
      toast.error("CrashFrog request failed.");
      console.error(error);
      return null;
    } finally {
      setIsBusy(false);
    }
  };

  const changeBet = (nextAmount: number) => {
    const boundedAmount = Math.max(betConfig.min, nextAmount || betConfig.min);
    const cappedAmount = betConfig.max == null ? boundedAmount : Math.min(boundedAmount, betConfig.max);
    setBetAmount(cappedAmount);
  };

  const decreaseBet = () => {
    changeBet(betAmount - betConfig.step);
  };

  const increaseBet = () => {
    changeBet(betAmount + betConfig.step);
  };

  const mainButtonLabel =
    clientState.phase === CrashFrogPhase.IDLE
      ? "Bet"
      : clientState.phase === CrashFrogPhase.BET_PLACED
        ? "Starting..."
        : clientState.phase === CrashFrogPhase.RUNNING
          ? "Cashout"
          : "Play Again";

  const handleMainAction = async () => {
    if (isMaxWinSequenceActive || isReturnAnimating) {
      return;
    }

    if (clientState.phase === CrashFrogPhase.IDLE) {
      await sendAction({
        action: CrashFrogAction.PLACE_BET,
        betData: {
          amount: toMilliunits(betAmount),
        },
      });
      return;
    }

    if (clientState.phase === CrashFrogPhase.BET_PLACED) {
      return;
    }

    if (clientState.phase === CrashFrogPhase.RUNNING) {
      clearPendingStepTimer();
      await sendAction({
        action: CrashFrogAction.CASHOUT,
        requestedMultiplier: clientState.currentMultiplier,
      });
      return;
    }

    await sendAction({ action: CrashFrogAction.INITIALISE });
  };

  const handleCancelBet = async () => {
    if (isMaxWinSequenceActive || isReturnAnimating) {
      return;
    }

    await sendAction({
      action: CrashFrogAction.CANCEL_BET,
    });
  };

  const handleResultAcknowledge = async () => {
    if (isBusy || isReturnAnimating) {
      return;
    }

    const shouldAnimateReturn = cashoutCinematic != null || overlay === "MAX WIN" || overlay === "CRASHED";

    if (shouldAnimateReturn) {
      const shouldReenterFromWater = overlay === "CRASHED" || crashEffect != null;
      setCashoutCinematic(null);
      setOverlay("");
      setSubOverlay("");
      setMaxWinCelebration(null);
      await animateReturnToStart({ reenterFromWater: shouldReenterFromWater });
    }

    publishPlatformGameStatus("gameAnimationCompleted");
  pendingPlatformNetPositionFlushRef.current = true;
    publishPlatformGameStatus("gameIdle");

    resetRoundVisuals();
    setClientState({ phase: CrashFrogPhase.IDLE, balance });

    await sendAction({ action: CrashFrogAction.INITIALISE });
  };

  const handleAutoplaySave = () => {
    changeBet(autoplaySettings.betAmount);
    setAutoplayPanelOpen(false);
    setAutoplayRuntime({
      active: true,
      remaining: autoplaySettings.playCount,
      settings: { ...autoplaySettings },
    });
    publishPlatformAutoplayStatus(true);
    toast.success("Autoplay started.");
  };

  const handlePadSelection = async (rowIndex: number, riskLevel: CrashFrogRiskLevel, wagerAmount = betAmount) => {
    if (clientState.phase !== CrashFrogPhase.RUNNING || isBusy || isReturnAnimating || frogVisualState !== "idle" || maxWinCelebration) {
      return;
    }

    setPendingPadSelection({
      jumpIndex: clientState.currentJumpIndex + 1,
      rowIndex,
    });

    await sendAction({
      action: CrashFrogAction.STEP,
      requestedRowIndex: rowIndex,
      requestedRiskLevel: riskLevel,
      amount: toMilliunits(wagerAmount),
    });
  };

  const currentMultiplier =
    clientState.phase === CrashFrogPhase.RUNNING
      ? clientState.currentMultiplier
      : "finalMultiplier" in clientState
        ? clientState.finalMultiplier
        : 1;

  const canApplyDebugSettings =
    isRiskConfigValid(draftRiskConfig) &&
    clientState.phase !== CrashFrogPhase.RUNNING &&
    clientState.phase !== CrashFrogPhase.BET_PLACED;

  const updateDraftRiskConfig = (key: CrashFrogRiskConfigKey, value: number) => {
    setDraftRiskConfig((currentConfig) => ({
      ...currentConfig,
      [key]: key === "targetRtp" ? Number(value.toFixed(2)) : roundRiskValue(value),
    }));
    setDebugValidationMessage("");
  };

  const applyDebugSettings = () => {
    if (!isRiskConfigValid(draftRiskConfig)) {
      setDebugValidationMessage("Safe survival must be above balanced, and balanced must be above risky.");
      return;
    }

    const sanitizedConfig = sanitizeRiskConfig(draftRiskConfig);
    window.localStorage.setItem(DEBUG_RISK_CONFIG_STORAGE_KEY, JSON.stringify(sanitizedConfig));
    window.localStorage.setItem(DEBUG_ALWAYS_WIN_STORAGE_KEY, String(draftDebugAlwaysWin));
    setRiskConfig(sanitizedConfig);
    setDebugAlwaysWin(draftDebugAlwaysWin);
    setDebugDrawerOpen(false);
    window.location.reload();
  };

  const resetDebugSettings = () => {
    setDraftRiskConfig({ ...DEFAULT_CRASHFROG_RISK_CONFIG });
    setDraftDebugAlwaysWin(false);
    setDebugValidationMessage("");
  };

  const pondWidth = getPondWidth(renderedColumnCount);
  const autoplayBetOptions = getAutoplayBetOptions(betConfig, autoplaySettings.betAmount || betAmount);
  const autoplayButtonLabel = isAutoplayActive ? `${autoplayRuntime.remaining} Left` : "Autoplay";
  const pondPads = buildPondPads(renderedColumnCount);
  const runDepthProgress = clientState.phase === CrashFrogPhase.RUNNING
    ? Math.max(0, (clientState.currentJumpIndex + 1) / Math.max(1, clientState.totalJumpCount))
    : Math.max(0, jumps.length / BOARD_TOTAL_COLUMNS);
  const multiplierDepthPressure = Math.min(1, Math.log2(Math.max(Number(currentMultiplier || 1), 1)) / 4.8);
  const depthProgress = Math.min(1, Math.max(runDepthProgress, multiplierDepthPressure * 0.82));
  const currentLineOpacity = 0.08 + depthProgress * 0.24;
  const shimmerOpacity = 0.06 + depthProgress * 0.26;
  const lowerLifeOpacity = 0.18 + depthProgress * 0.74;
  const dragonflyActivity = 22 - depthProgress * 7;
  const finalBankStartX = getFinalBankStartX(renderedColumnCount);
  const finalBankPosition = getFinalBankPosition(renderedColumnCount);
  const isMaxWinSequenceActive = maxWinCelebration != null;
  const isFinalBankCelebrating = maxWinCelebration?.stage === "celebrating";
  const shouldPinCameraToFinalBank =
    !isReturnAnimating && (clientState.phase === CrashFrogPhase.RUNNING
      ? clientState.currentJumpIndex >= BOARD_TOTAL_COLUMNS - 2
      : isMaxWinSequenceActive || jumps.length >= BOARD_TOTAL_COLUMNS - 1);
  const displayCameraX = shouldPinCameraToFinalBank ? Math.max(0, pondWidth - CAMERA_WIDTH) : cameraX;
  const currentRowIndex = clientState.phase === CrashFrogPhase.RUNNING ? clientState.currentRowIndex : BOARD_START_ROW_INDEX;
  const activeRiskConfig = clientState.phase === CrashFrogPhase.RUNNING ? clientState.riskConfig : riskConfig;
  const activeFirstChoiceComplete = clientState.phase === CrashFrogPhase.RUNNING ? clientState.firstChoiceComplete : false;
  const availableNextPads =
    clientState.phase === CrashFrogPhase.RUNNING && frogVisualState === "idle" && !isBusy && !isReturnAnimating && !overlay && !isMaxWinSequenceActive
      ? getAvailableNextPads(clientState.currentJumpIndex, currentRowIndex, pondPads, clientState.currentMultiplier, activeFirstChoiceComplete, activeRiskConfig)
      : [];
  const boardRenderBuffer = BOARD_PAD_X_SPACING * 2;
  const boardRenderMinX = Math.max(0, displayCameraX - boardRenderBuffer);
  const boardRenderMaxX = displayCameraX + CAMERA_WIDTH + boardRenderBuffer;
  const visiblePondPads = pondPads.filter((pad) => pad.x >= boardRenderMinX && pad.x <= boardRenderMaxX);
  const visibleAvailableNextPads = availableNextPads.filter((pad) => pad.x >= boardRenderMinX && pad.x <= boardRenderMaxX);
  const visibleJumps = jumps.filter((jump) => {
    const jumpPosition =
      visualJumpPositions[jump.jumpIndex] ??
      getForwardPadPosition(jump.jumpIndex, jump.gridPosition?.rowIndex ?? getFallbackRowIndex(jump.jumpIndex));

    return jumpPosition.x >= boardRenderMinX && jumpPosition.x <= boardRenderMaxX;
  });

  useEffect(() => {
    if (!isAutoplayActive || !autoplayRuntime.settings) {
      return;
    }

    if (isBusy || isReturnAnimating || autoplayPanelOpen || pendingOpeningJump || frogVisualState !== "idle") {
      return;
    }

    if (cashoutCinematic || overlay || maxWinCelebration || crashEffect) {
      return;
    }

    if (clientState.phase === CrashFrogPhase.IDLE) {
      if (autoplayRuntime.remaining <= 0) {
        clearPendingStepTimer();
        setAutoplayRuntime({ active: false, remaining: 0, settings: null });
        toast.success("Autoplay complete.");
        return;
      }

      stepTimerRef.current = window.setTimeout(() => {
        void (async () => {
          const response = await sendAction({
            action: CrashFrogAction.PLACE_BET,
            betData: {
              amount: toMilliunits(autoplayRuntime.settings?.betAmount ?? betAmount),
            },
          });

          if (!response) {
            stopAutoplay(false);
          }
        })();
      }, AUTO_ACTION_DELAY_MS);

      return () => clearPendingStepTimer();
    }

    if (clientState.phase !== CrashFrogPhase.RUNNING) {
      return;
    }

    if (clientState.cashoutUnlocked && clientState.currentMultiplier >= autoplayRuntime.settings.cashoutMultiplier) {
      stepTimerRef.current = window.setTimeout(() => {
        void (async () => {
          const response = await sendAction({
            action: CrashFrogAction.CASHOUT,
            requestedMultiplier: clientState.currentMultiplier,
          });

          if (!response) {
            stopAutoplay(false);
          }
        })();
      }, AUTO_ACTION_DELAY_MS);

      return () => clearPendingStepTimer();
    }

    const nextRiskLevel = resolveAutoplayRiskLevel(autoplayRuntime.settings.riskProfile, clientState.currentJumpIndex + 1);
    const selectedPad = availableNextPads.find((pad) => pad.riskLevel === nextRiskLevel);

    if (!selectedPad) {
      return;
    }

    stepTimerRef.current = window.setTimeout(() => {
      void handlePadSelection(selectedPad.rowIndex, selectedPad.riskLevel, autoplayRuntime.settings?.betAmount ?? betAmount);
    }, AUTO_ACTION_DELAY_MS);

    return () => clearPendingStepTimer();
  }, [
    autoplayPanelOpen,
    autoplayRuntime,
    availableNextPads,
    betAmount,
    cashoutCinematic,
    clientState,
    crashEffect,
    frogVisualState,
    isAutoplayActive,
    isBusy,
    isReturnAnimating,
    maxWinCelebration,
    overlay,
    pendingOpeningJump,
  ]);
  const frogScale = START_SCREEN_FROG_SCALE;
  const cameraTrackStyle: CSSProperties = {
    transform: `translateX(${-displayCameraX}px)`,
  };
  const frogLayerStyle: CSSProperties = {
    transform: `translate(${frogPosition.x}px, ${frogPosition.y - 40}px)`,
  };

  const getPadResponseClassName = (columnIndex: number, rowIndex: number): string => {
    if (!landingResponsePad) {
      return "";
    }

    const columnDistance = Math.abs(columnIndex - landingResponsePad.columnIndex);
    const rowDistance = Math.abs(rowIndex - landingResponsePad.rowIndex);

    if (columnDistance === 0 && rowDistance === 0) {
      return "pond-pad__shape--bobbing pond-pad__shadow--bobbing";
    }

    if (columnDistance <= 1 && rowDistance <= 1) {
      return "pond-pad__shape--responding pond-pad__shadow--responding";
    }

    return "";
  };

  const getPadSurfaceResponseClassName = (columnIndex: number, rowIndex: number): string => {
    if (!landingResponsePad) {
      return "";
    }

    const columnDistance = Math.abs(columnIndex - landingResponsePad.columnIndex);
    const rowDistance = Math.abs(rowIndex - landingResponsePad.rowIndex);

    if (columnDistance === 0 && rowDistance === 0) {
      return "pond-pad__surface--bobbing";
    }

    if (columnDistance <= 1 && rowDistance <= 1) {
      return "pond-pad__surface--responding";
    }

    return "";
  };

  const isBetPlacedPhase = clientState.phase === CrashFrogPhase.BET_PLACED;
  const canShowCashout = clientState.phase === CrashFrogPhase.RUNNING && clientState.cashoutUnlocked;
  const showMainAction = !isAutoplayActive && clientState.phase !== CrashFrogPhase.BET_PLACED && (clientState.phase !== CrashFrogPhase.RUNNING || canShowCashout);
  const canEditBetAmount = !betConfig.isFixed && clientState.phase !== CrashFrogPhase.RUNNING && clientState.phase !== CrashFrogPhase.BET_PLACED && !isMaxWinSequenceActive && !isReturnAnimating;
  const stagePromptVisible =
    !introOverlayDismissed && (clientState.phase === CrashFrogPhase.IDLE || clientState.phase === CrashFrogPhase.BET_PLACED);
  const mainActionClassName =
    canShowCashout
      ? "main-action main-action--cashout"
      : clientState.phase === CrashFrogPhase.BET_PLACED
        ? "main-action main-action--start"
        : "main-action";
  const showLoadingScreen = !gameLoaded || loadingProgress < 100;
  const roundResultPresentation = cashoutCinematic
    ? {
        tone: "cashout" as const,
        title: "CASHOUT",
        detail: `${formatMultiplier(cashoutCinematic.finalMultiplier)} • ${formatCurrency(cashoutCinematic.winAmount)}`,
      }
    : overlay === "CRASHED"
      ? {
          tone: "crash" as const,
          title: "Splosh!",
          detail: "",
        }
      : overlay === "MAX WIN"
        ? {
            tone: "cashout" as const,
            title: "WIN",
            detail: subOverlay,
          }
        : null;

  if (showLoadingScreen) {
    return (
      <div className={`crashfrog-app ${compactView ? "crashfrog-app--mobile" : "crashfrog-app--desktop"}`}>
        <ToastContainer />
        <div className="loading-splash">
          <div className="loading-splash__hero">
            <div className="loading-splash__frogs">
              <FrogToken variant="brown" mirrored className="loading-splash__frog loading-splash__frog--brown" />
              <FrogToken variant="green" className="loading-splash__frog loading-splash__frog--green" />
              <FrogToken variant="red" className="loading-splash__frog loading-splash__frog--red" />
            </div>
            <CrashFrogWordmark />
            <p>Waiting for platform initialise and engine session state.</p>
            <div className="loading-splash__meter">
              <div className="loading-splash__meter-fill" style={{ width: `${Math.max(6, loadingProgress)}%` }} />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`crashfrog-app ${compactView ? "crashfrog-app--mobile" : "crashfrog-app--desktop"}`}>
      <ToastContainer />

      <div className="crashfrog-frame">
        {debugDrawerOpen ? <button className="debug-backdrop" aria-label="Close debug panel" onClick={() => setDebugDrawerOpen(false)} /> : null}
        <aside className={`debug-drawer ${debugDrawerOpen ? "debug-drawer--open" : ""}`}>
          <div className="debug-drawer__header">
            <div>
              <span className="debug-drawer__eyebrow">Math Debug</span>
              <h2>Risk Ladder</h2>
            </div>
            <button className="debug-drawer__close" onClick={() => setDebugDrawerOpen(false)} aria-label="Close debug panel">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>

          <div className="debug-drawer__body">
            <div className="debug-metric-grid">
              <div className="debug-metric-card">
                <span>Active RTP</span>
                <strong>{Math.round(riskConfig.targetRtp * 100)}%</strong>
              </div>
              <div className="debug-metric-card">
                <span>Survive Odds</span>
                <strong>{`${formatPercentage(riskConfig.safeSurvival)} / ${formatPercentage(riskConfig.balancedSurvival)} / ${formatPercentage(riskConfig.riskySurvival)}`}</strong>
              </div>
              <div className="debug-metric-card">
                <span>Guaranteed Winner</span>
                <strong>{debugAlwaysWin ? "On" : "Off"}</strong>
              </div>
            </div>

            <p className="debug-drawer__note">
              CrashFrog now prices each pad from the chosen risk lane. The engine rolls one <code>rngService.get()</code> value from 1 to 10 on every step and compares it with the selected survival rate.
            </p>
            <p className="debug-drawer__note">
              The client never invents outcomes. These tuning values are forwarded at <code>START_GAME</code> so the engine can price the ladder and resolve every jump authoritatively.
            </p>
            <p className="debug-drawer__note">
              The guaranteed winner toggle is a debug-only engine override. It rides along on <code>START_GAME</code> and is only consumed where the engine decides whether a jump crashes.
            </p>

            <div className="debug-weight-list">
              {RISK_CONFIG_FIELDS.map((field) => (
                <label key={field.key} className="debug-weight-row">
                  <div>
                    <span>{field.label}</span>
                    <small>{field.helper}</small>
                  </div>
                  <input
                    type="number"
                    min={field.key === "targetRtp" ? 0.5 : 0.1}
                    max={0.99}
                    step={0.01}
                    value={draftRiskConfig[field.key]}
                    onChange={(event) => updateDraftRiskConfig(field.key, Number(event.target.value))}
                  />
                </label>
              ))}
              <label className="debug-toggle-row">
                <div>
                  <span>Guaranteed winner</span>
                  <small>Every selected lily survives while this debug flag is enabled.</small>
                </div>
                <input
                  type="checkbox"
                  checked={draftDebugAlwaysWin}
                  onChange={(event) => setDraftDebugAlwaysWin(event.target.checked)}
                />
              </label>
            </div>

            <div className="debug-drawer__footnote">
              <strong>Apply behavior</strong>
              <p>Applying reloads the shell and uses these values on the next engine-driven round generated at <code>START_GAME</code>. Survival rates are rounded to the d10 grid used by the engine, and the guaranteed winner flag can be removed from production by deleting that one tuning field and its math-state branch.</p>
            </div>

            {debugValidationMessage ? <p className="debug-drawer__error">{debugValidationMessage}</p> : null}
            {!canApplyDebugSettings ? (
              <p className="debug-drawer__warning">
                {clientState.phase === CrashFrogPhase.RUNNING || clientState.phase === CrashFrogPhase.BET_PLACED
                  ? "Finish or cancel the current round before applying new math settings."
                  : "Keep safe survival above balanced, and balanced above risky."}
              </p>
            ) : null}
          </div>

          <div className="debug-drawer__actions">
            <button className="cancel-button" onClick={resetDebugSettings}>Reset</button>
            <button className="main-action debug-drawer__apply" onClick={applyDebugSettings} disabled={!canApplyDebugSettings}>
              Apply And Reload
            </button>
          </div>
        </aside>

        <main className="crashfrog-main">
          <section className="stage-shell">
            <div className="pond-viewport">
              <div className="stage-hud stage-hud--top">
                <div className="stage-hud__cluster stage-hud__cluster--left">
                  <div className="balance-chip balance-chip--floating">
                    <span>Balance</span>
                    <strong>{formatCurrency(balance)}</strong>
                  </div>

                  <div className="balance-chip balance-chip--floating balance-chip--multiplier">
                    <span>Multiplier</span>
                    <strong>{formatMultiplier(Number(currentMultiplier || 1))}</strong>
                  </div>
                </div>

                <div className="stage-hud__cluster stage-hud__cluster--right">
                  <div className="history-ribbon history-ribbon--floating">
                    <div className="history-pill history-pill--live">{formatMultiplier(Number(currentMultiplier || 1))}</div>
                    {history.length > 0 ? (
                      history.slice(0, 2).map((entry, index) => (
                        <div key={`${entry}-${index}`} className={`history-pill ${entry >= 2 ? "history-pill--good" : "history-pill--flat"}`}>
                          {formatMultiplier(entry)}
                        </div>
                      ))
                    ) : (
                      <div className="history-pill history-pill--placeholder">0.00x</div>
                    )}
                  </div>
                  <button
                    className={`hud-button hud-button--icon music-toggle ${musicEnabled ? "" : "music-toggle--muted"}`}
                    type="button"
                    onClick={() => {
                      setMusicEnabled((currentValue) => {
                        const nextValue = !currentValue;
                        if (nextValue) {
                          void ensureMusicPlaying(true);
                        }
                        return nextValue;
                      });
                    }}
                    aria-label={musicEnabled ? "Mute backing music" : "Enable backing music"}
                    title={musicEnabled ? "Mute backing music" : "Enable backing music"}
                  >
                    <svg viewBox="0 0 24 24" className="hud-button__icon" aria-hidden="true">
                      <path d="M4 14h3l5 4V6L7 10H4Z" fill="currentColor" stroke="none" />
                      {musicEnabled ? (
                        <>
                          <path d="M16 9c1.4 1 2 2.2 2 3s-.6 2-2 3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                          <path d="M18.8 6.8c2.1 1.6 3.2 3.6 3.2 5.2s-1.1 3.6-3.2 5.2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                        </>
                      ) : (
                        <path d="M16 8 22 16M22 8l-6 8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                      )}
                    </svg>
                  </button>
                </div>
              </div>

              {stagePromptVisible ? (
                <div className="stage-prompt">
                  <div className="stage-prompt__card stage-prompt__card--hero">
                    <div className="stage-prompt__frogs">
                      <FrogToken variant="brown" mirrored className="stage-prompt__frog stage-prompt__frog--brown" />
                      <FrogToken variant="green" className="stage-prompt__frog stage-prompt__frog--green" />
                      <FrogToken variant="red" className="stage-prompt__frog stage-prompt__frog--red" />
                    </div>
                    <CrashFrogWordmark compact />
                    <button className="main-action stage-prompt__play" onClick={() => setIntroOverlayDismissed(true)}>
                      Play
                    </button>
                  </div>
                </div>
              ) : null}

              <svg className={`pond-scene ${overlay === "CRASHED" ? "is-shaking" : ""}`} viewBox={`0 0 ${CAMERA_WIDTH} ${POND_HEIGHT}`} preserveAspectRatio="xMinYMid meet">
          <defs>
            <pattern id="water" x="0" y="0" width="180" height="120" patternUnits="userSpaceOnUse">
              <animateTransform attributeName="patternTransform" type="translate" values="0 0; -90 8; -180 0" dur="11s" repeatCount="indefinite" />
              <path d="M 0 64 C 22 28 88 28 112 60 C 138 94 178 92 196 56" fill="none" stroke="#8ed7ff" strokeWidth="8" opacity="0.18" />
              <path d="M -30 112 C 8 72 72 72 108 108 C 144 142 208 140 242 98" fill="none" stroke="#d8f3ff" strokeWidth="5" opacity="0.11" />
            </pattern>
            <linearGradient id="pondWater" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#1f7ef1" />
              <stop offset="55%" stopColor="#27a2f4" />
              <stop offset="100%" stopColor="#52b8f8" />
            </linearGradient>
            <radialGradient id="shoreGlow" cx="50%" cy="50%" r="70%">
              <stop offset="0%" stopColor="#88db4f" />
              <stop offset="100%" stopColor="#5fbb31" />
            </radialGradient>
            <linearGradient id="padFill" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#86dd22" />
              <stop offset="100%" stopColor="#3ea90d" />
            </linearGradient>
            <linearGradient id="depthVeil" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0f5bb1" stopOpacity="0" />
              <stop offset="52%" stopColor="#0d5ca8" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#063f7d" stopOpacity="0.44" />
            </linearGradient>
            <radialGradient id="depthShimmer" cx="50%" cy="45%" r="65%">
              <stop offset="0%" stopColor="#d8f3ff" stopOpacity="0.34" />
              <stop offset="38%" stopColor="#8ed7ff" stopOpacity="0.08" />
              <stop offset="100%" stopColor="#8ed7ff" stopOpacity="0" />
            </radialGradient>
            <filter id="softShadow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="8" stdDeviation="8" floodColor="#0b3b77" floodOpacity="0.32" />
            </filter>
            <linearGradient id="fireGlow" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="50%" stopColor="#fb923c" />
              <stop offset="100%" stopColor="#dc2626" />
            </linearGradient>
            <linearGradient id="crashRibbon" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ef4444" />
              <stop offset="100%" stopColor="#7f1d1d" />
            </linearGradient>
          </defs>

          <g className="camera-track" style={cameraTrackStyle}>
            <rect width={pondWidth} height={POND_HEIGHT} fill="url(#pondWater)" />
            <rect width={pondWidth} height={POND_HEIGHT} fill="url(#water)" opacity="0.95" />
            <rect width={pondWidth} height={POND_HEIGHT} fill="url(#depthVeil)" opacity={0.16 + depthProgress * 0.24} />
            <rect width={pondWidth} height={POND_HEIGHT} fill="url(#depthShimmer)" opacity={shimmerOpacity} className="water-shimmer" />
            <g className="current-lines" opacity={currentLineOpacity}>
              <path d={`M 40 598 C 194 534 366 526 536 560 C 686 592 864 596 1034 548 C 1190 504 1380 500 1564 540`} className="current-lines__path current-lines__path--one" />
              <path d={`M -20 694 C 160 652 356 650 546 688 C 728 724 930 724 1118 680 C 1294 638 1464 634 1636 666`} className="current-lines__path current-lines__path--two" />
              <path d={`M 84 790 C 250 760 420 760 586 792 C 760 826 958 828 1148 790 C 1322 754 1492 752 1660 782`} className="current-lines__path current-lines__path--three" />
            </g>
            <path d="M 0 0 C 170 30 220 220 230 430 C 242 630 212 812 178 900 L 0 900 Z" fill="url(#shoreGlow)" />
            <path d="M 0 0 C 174 32 226 228 234 436 C 244 638 214 818 182 900" fill="none" stroke="#2a8834" strokeWidth="10" opacity="0.52" />
            <path d={`M ${finalBankStartX + 192} 0 C ${finalBankStartX + 132} 150 ${finalBankStartX + 122} 320 ${finalBankStartX + 130} 456 C ${finalBankStartX + 140} 634 ${finalBankStartX + 172} 794 ${finalBankStartX + 227} 900 L ${pondWidth} 900 L ${pondWidth} 0 Z`} fill="#5cbf2f" opacity="0.88" />
            <path d={`M ${finalBankStartX} 258 C ${finalBankStartX + 38} 206 ${finalBankStartX + 104} 194 ${finalBankStartX + 170} 222 C ${finalBankStartX + 208} 242 ${finalBankStartX + 234} 308 ${finalBankStartX + 230} 392 C ${finalBankStartX + 224} 534 ${finalBankStartX + 180} 694 ${finalBankStartX + 112} 842 L ${pondWidth} 900 L ${pondWidth} 238 C ${pondWidth - 42} 204 ${pondWidth - 118} 186 ${finalBankStartX + 80} 198 C ${finalBankStartX + 46} 202 ${finalBankStartX + 18} 222 ${finalBankStartX} 258 Z`} fill="url(#shoreGlow)" opacity="0.96" />
            <path d={`M ${finalBankStartX + 12} 274 C ${finalBankStartX + 58} 226 ${finalBankStartX + 126} 214 ${finalBankStartX + 186} 240 C ${finalBankStartX + 228} 258 ${finalBankStartX + 248} 324 ${finalBankStartX + 240} 404 C ${finalBankStartX + 228} 542 ${finalBankStartX + 186} 692 ${finalBankStartX + 124} 824`} fill="none" stroke="#2a8834" strokeWidth="10" opacity="0.42" />

            <g className="shore-reeds shore-reeds--left" transform="translate(114 488)">
              <path d="M 0 96 C -4 44 10 18 18 0" />
              <path d="M 20 102 C 18 58 30 20 42 -8" />
              <path d="M 38 98 C 30 54 38 18 56 -2" />
              <path d="M 56 104 C 54 62 70 26 86 8" />
            </g>
            <g className="shore-cattails" transform={`translate(${finalBankStartX + 74} 478)`}>
              <path d="M 0 126 C -6 62 -2 20 8 -12" />
              <path d="M 24 132 C 18 70 22 24 34 -8" />
              <path d="M 48 128 C 42 68 46 26 58 0" />
              <rect x="4" y="-22" width="8" height="34" rx="4" />
              <rect x="30" y="-18" width="8" height="32" rx="4" />
            </g>
            <g className="shore-flowers" transform={`translate(${finalBankStartX + 120} 720)`}>
              <circle cx="0" cy="0" r="10" />
              <circle cx="34" cy="22" r="8" />
              <circle cx="58" cy="-10" r="9" />
            </g>
            {BIRD_SILHOUETTES.map((bird) => (
              <g key={bird.id} className="ambient-bird" transform={`translate(${bird.x} ${bird.y}) scale(${bird.scale})`} style={{ animationDelay: bird.delay }}>
                <path d="M -16 0 Q -8 -10 0 0 Q 8 -10 16 0" />
              </g>
            ))}

            <g opacity="0.86" transform={`translate(${finalBankStartX + 136} 694)`}>
              <ellipse cx="0" cy="118" rx="132" ry="86" fill="#4ea825" />
              <ellipse cx="28" cy="144" rx="112" ry="68" fill="#78c83b" />
              <ellipse cx="-38" cy="58" rx="36" ry="28" fill="#f44336" />
              <ellipse cx="2" cy="34" rx="28" ry="22" fill="#f44336" />
              <ellipse cx="36" cy="78" rx="24" ry="18" fill="#f44336" />
              <rect x="-44" y="68" width="4" height="32" rx="2" fill="#ffe5c2" />
              <rect x="-2" y="44" width="4" height="26" rx="2" fill="#ffe5c2" />
              <rect x="34" y="88" width="4" height="22" rx="2" fill="#ffe5c2" />
            </g>

            <g className={`final-bank ${isFinalBankCelebrating ? "final-bank--celebrating" : ""}`} transform={`translate(${finalBankPosition.x} ${finalBankPosition.y})`} opacity={0.84 + depthProgress * 0.14}>
              <ellipse className="final-bank__shadow" cx="0" cy="50" rx="126" ry="38" />
              <ellipse className="final-bank__patch" cx="0" cy="34" rx="108" ry="46" />
              <ellipse className="final-bank__patch final-bank__patch--inner" cx="18" cy="22" rx="90" ry="34" />
              {FINAL_BANK_FROGS.map((frog) => (
                <g key={frog.id} className={`final-bank__frog ${isFinalBankCelebrating ? "final-bank__frog--celebrating" : ""}`} transform={`translate(${frog.x} ${frog.y}) scale(${frog.scale})`} style={{ animationDelay: frog.delay }}>
                  <SceneFrogToken variant={frog.variant} mirrored={frog.mirrored} className="final-bank__frog-token" />
                </g>
              ))}
            </g>

            <g opacity="0.4" transform={`translate(${finalBankStartX + 70} 332)`}>
              <rect x="0" y="0" width="64" height="42" rx="14" fill="#ddd8bf" />
              <rect x="38" y="52" width="44" height="30" rx="10" fill="#ddd8bf" />
              <rect x="8" y="92" width="74" height="50" rx="16" fill="#ddd8bf" />
            </g>

            <g opacity="0.8">
              <ellipse cx="88" cy="760" rx="74" ry="52" fill="#49a219" />
              <ellipse cx="82" cy="796" rx="58" ry="44" fill="#76cb2c" />
              <circle cx="62" cy="614" r="24" fill="#f44336" />
              <circle cx="97" cy="655" r="20" fill="#f44336" />
              <circle cx="44" cy="681" r="18" fill="#f44336" />
              <rect x="40" y="634" width="4" height="28" rx="2" fill="#ffe5c2" />
              <rect x="74" y="673" width="4" height="24" rx="2" fill="#ffe5c2" />
              <rect x="25" y="697" width="4" height="20" rx="2" fill="#ffe5c2" />
            </g>

            <g opacity="0.35">
              <rect x="18" y="160" width="42" height="34" rx="10" fill="#ddd8bf" />
              <rect x="44" y="226" width="34" height="26" rx="9" fill="#ddd8bf" />
              <rect x="18" y="272" width="58" height="44" rx="14" fill="#ddd8bf" />
              <rect x="64" y="342" width="28" height="24" rx="8" fill="#ddd8bf" />
            </g>

            {AMBIENT_SHADOW_FISH.map((fish) => (
              <g key={fish.id} transform={`translate(${fish.x} ${fish.y}) scale(${fish.scale})`} opacity={fish.y > 600 ? lowerLifeOpacity : 0.38 + depthProgress * 0.24}>
                <g className={`ambient-fish ambient-fish--shadow ambient-fish--${fish.route}`} style={{ animationDuration: fish.duration, animationDelay: fish.delay }}>
                  <FishToken tone="shadow" mirrored={fish.mirrored} className="ambient-fish__token" />
                </g>
              </g>
            ))}
            {AMBIENT_BUBBLE_STREAMS.map((stream) => (
              <g key={stream.id} transform={`translate(${stream.x} ${stream.y}) scale(${stream.scale})`} opacity={lowerLifeOpacity}>
                <g className="ambient-bubble-stream" style={{ animationDuration: stream.duration, animationDelay: stream.delay }}>
                  <circle cx="0" cy="0" r="4.2" />
                  <circle cx="-8" cy="-18" r="2.8" />
                  <circle cx="6" cy="-34" r="3.2" />
                  <circle cx="-4" cy="-54" r="2.2" />
                </g>
              </g>
            ))}
            {ambientMoment ? (
              <g
                key={ambientMoment.id}
                transform={`translate(${ambientMoment.x} ${ambientMoment.y}) scale(${ambientMoment.scale})`}
                opacity={0.52 + depthProgress * 0.22}
              >
                {ambientMoment.kind === "fish-breach" ? (
                  <g className="ambient-moment ambient-moment--fish-breach" style={{ ["--moment-duration" as string]: `${ambientMoment.durationMs}ms` }}>
                    <ellipse className="ambient-moment__ripple ambient-moment__ripple--outer" cx="0" cy="28" rx="34" ry="10" />
                    <ellipse className="ambient-moment__ripple ambient-moment__ripple--inner" cx="0" cy="28" rx="20" ry="6" />
                    <g className="ambient-moment__splash">
                      <path d="M -16 18 C -10 4 -4 -6 0 -12 C 4 -2 8 8 16 18" />
                      <circle cx="-10" cy="2" r="2.6" />
                      <circle cx="8" cy="-2" r="2.2" />
                      <circle cx="2" cy="-12" r="2.8" />
                    </g>
                    <g className="ambient-moment__fish-wrap">
                      <g transform={ambientMoment.mirrored ? "scale(-1 1)" : undefined}>
                        <FishToken tone="predator" className="ambient-moment__fish" />
                      </g>
                    </g>
                  </g>
                ) : null}
                {ambientMoment.kind === "petal-gust" ? (
                  <g
                    className="ambient-moment ambient-moment--petal-gust"
                    style={{
                      ["--moment-duration" as string]: `${ambientMoment.durationMs}ms`,
                      ["--gust-drift-x" as string]: `${ambientMoment.driftX ?? 140}px`,
                      ["--gust-drift-y" as string]: `${ambientMoment.driftY ?? 0}px`,
                    }}
                  >
                    <ellipse className="ambient-moment__petal" cx="-12" cy="0" rx="5" ry="3" transform="rotate(-14 -12 0)" />
                    <ellipse className="ambient-moment__petal ambient-moment__petal--light" cx="4" cy="-9" rx="4.4" ry="2.8" transform="rotate(20 4 -9)" />
                    <ellipse className="ambient-moment__petal" cx="16" cy="4" rx="4.6" ry="3" transform="rotate(-28 16 4)" />
                    <ellipse className="ambient-moment__petal ambient-moment__petal--small" cx="34" cy="-4" rx="3.8" ry="2.4" transform="rotate(8 34 -4)" />
                    <ellipse className="ambient-moment__petal ambient-moment__petal--small" cx="52" cy="8" rx="3.6" ry="2.2" transform="rotate(-24 52 8)" />
                  </g>
                ) : null}
                {ambientMoment.kind === "sun-glint" ? (
                  <g className="ambient-moment ambient-moment--sun-glint" style={{ ["--moment-duration" as string]: `${ambientMoment.durationMs}ms` }}>
                    <path className="ambient-moment__glint" d="M 0 -9 L 0 9 M -9 0 L 9 0" />
                    <path className="ambient-moment__glint ambient-moment__glint--small" d="M 22 -2 L 22 6 M 18 2 L 26 2" />
                    <path className="ambient-moment__glint ambient-moment__glint--small" d="M -20 8 L -20 14 M -23 11 L -17 11" />
                    <circle className="ambient-moment__glint-dot" cx="34" cy="10" r="1.8" />
                    <circle className="ambient-moment__glint-dot" cx="-30" cy="-8" r="1.6" />
                  </g>
                ) : null}
              </g>
            ) : null}
            {ambientPeekFrog ? (
              <g
                key={ambientPeekFrog.id}
                transform={`translate(${ambientPeekFrog.x} ${ambientPeekFrog.y}) scale(${ambientPeekFrog.scale})`}
                opacity={0.74 + depthProgress * 0.18}
              >
                <g className="ambient-peek-frog" style={{ ["--peek-duration" as string]: `${ambientPeekFrog.durationMs}ms` }}>
                  <ellipse className="ambient-peek-frog__ripple ambient-peek-frog__ripple--outer" cx="0" cy="24" rx="34" ry="10" />
                  <ellipse className="ambient-peek-frog__ripple ambient-peek-frog__ripple--inner" cx="0" cy="24" rx="22" ry="6.5" />
                  <g className="ambient-peek-frog__head-wrap">
                    <PeekFrogToken variant={ambientPeekFrog.variant} className="ambient-peek-frog__head" />
                  </g>
                  <ellipse className="ambient-peek-frog__surface" cx="0" cy="27" rx="30" ry="9" />
                  <ellipse className="ambient-peek-frog__surface ambient-peek-frog__surface--gloss" cx="0" cy="24" rx="24" ry="5" />
                </g>
              </g>
            ) : null}

            <g className="start-pad" transform={`translate(${START_LILY_POSITION.x} ${START_LILY_POSITION.y})`}>
              <LilyPadSurface
                seed={BOARD_START_ROW_INDEX + 21}
                scale={START_LILY_PAD_SCALE}
                shadowRx={54}
                shadowRy={20}
                shadowCy={10}
                shadowFill="#085d1b"
                shadowOpacity={0.16}
                theme={START_PAD_THEME}
                strokeWidth={5}
                shapeOpacity={1}
                label={clientState.phase === CrashFrogPhase.BET_PLACED ? "Ready" : clientState.phase === CrashFrogPhase.IDLE ? "Start" : undefined}
                labelY={10}
                labelClassName="pad-label pad-label--start"
              />
            </g>

            {visiblePondPads.map((pad) => (
              crashEffect && pad.columnIndex === crashEffect.columnIndex && pad.rowIndex === crashEffect.rowIndex ? null : (
                <g key={pad.id} transform={`translate(${pad.x} ${pad.y})`} className="pond-pad pond-pad--decorative">
                  <LilyPadSurface
                    seed={getPadVariantSeed(pad.columnIndex, pad.rowIndex)}
                    scale={DECORATIVE_LILY_PAD_SCALE}
                    shadowRx={46}
                    shadowRy={18}
                    shadowCy={10}
                    shadowFill="#0e67a8"
                    shadowOpacity={0.16}
                    theme={DECORATIVE_PAD_THEME}
                    shadowClassName={getPadResponseClassName(pad.columnIndex, pad.rowIndex)}
                    surfaceClassName={getPadSurfaceResponseClassName(pad.columnIndex, pad.rowIndex)}
                    shapeOpacity={0.9}
                    underlay={renderDecorativeWaterAccent(getPadVariantSeed(pad.columnIndex, pad.rowIndex, 15))}
                    overlay={renderDecorativePadExtras(getPadVariantSeed(pad.columnIndex, pad.rowIndex, 9))}
                  />
                </g>
              )
            ))}

            {visibleAvailableNextPads.map((pad) => (
              <g
                key={`candidate-${pad.id}-${pad.riskLevel}`}
                transform={`translate(${pad.x} ${pad.y})`}
                className="pond-pad pond-pad--candidate"
                onClick={() => void handlePadSelection(pad.rowIndex, pad.riskLevel)}
                role="button"
                aria-label={`${getRiskLevelLabel(pad.riskLevel)} risk pad paying ${formatMultiplier(pad.projectedMultiplier)}`}
                tabIndex={0}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    void handlePadSelection(pad.rowIndex, pad.riskLevel);
                  }
                }}
              >
                {(() => {
                  const riskAccent = getCandidateRiskAccent(pad.riskLevel);

                  return (
                <LilyPadSurface
                  seed={getPadVariantSeed(pad.columnIndex, pad.rowIndex, getRiskLevelSeedOffset(pad.riskLevel))}
                  scale={ACTIVE_LILY_PAD_SCALE}
                  shadowRx={50}
                  shadowRy={18}
                  shadowCy={10}
                  shadowFill="#0f5d95"
                  shadowOpacity={0.18}
                  theme={getCandidatePadTheme(pad.riskLevel)}
                  shapeClassName="candidate-pad__shape"
                  label={formatMultiplier(pad.projectedMultiplier)}
                  labelY={1}
                  labelDominantBaseline="middle"
                  labelClassName="candidate-pad__multiplier"
                  underlay={(
                    <>
                      <ellipse cx="0" cy="12" rx="56" ry="22" fill={riskAccent.glow} opacity={riskAccent.glowOpacity} className="candidate-pad__glow" />
                      <ellipse cx="0" cy="6" rx="52" ry="20" fill="none" stroke={riskAccent.ring} strokeWidth="3" className="candidate-pad__ring" />
                    </>
                  )}
                />
                  );
                })()}
              </g>
            ))}

            {visibleJumps.map((jump) => (
              jump.willCrash ? null : (
              <g
                key={`${jump.jumpIndex}-${jump.target.x}`}
                transform={`translate(${(visualJumpPositions[jump.jumpIndex] ?? getForwardPadPosition(jump.jumpIndex, jump.gridPosition?.rowIndex ?? getFallbackRowIndex(jump.jumpIndex))).x} ${(visualJumpPositions[jump.jumpIndex] ?? getForwardPadPosition(jump.jumpIndex, jump.gridPosition?.rowIndex ?? getFallbackRowIndex(jump.jumpIndex))).y})`}
                className="pond-pad pond-pad--landed"
              >
                <LilyPadSurface
                  seed={getPadVariantSeed(
                    jump.gridPosition?.columnIndex ?? jump.jumpIndex,
                    jump.gridPosition?.rowIndex ?? getFallbackRowIndex(jump.jumpIndex),
                    getRiskLevelSeedOffset(jump.riskLevel),
                  )}
                  scale={ACTIVE_LILY_PAD_SCALE}
                  shadowRx={40}
                  shadowRy={15}
                  shadowCy={5}
                  shadowFill="#0369a1"
                  shadowOpacity={0.4}
                  theme={getLandedPadTheme(jump.riskLevel)}
                  shadowClassName={getPadResponseClassName(jump.gridPosition?.columnIndex ?? jump.jumpIndex, jump.gridPosition?.rowIndex ?? getFallbackRowIndex(jump.jumpIndex))}
                  surfaceClassName={getPadSurfaceResponseClassName(jump.gridPosition?.columnIndex ?? jump.jumpIndex, jump.gridPosition?.rowIndex ?? getFallbackRowIndex(jump.jumpIndex))}
                  strokeWidth={3}
                  shapeOpacity={0.98}
                  label={!jump.willCrash ? formatMultiplier(jump.multiplier) : undefined}
                  labelY={8}
                  labelClassName="pad-label pad-label--landed"
                  underlay={<ellipse cx="5" cy="5" rx="40" ry="15" fill="none" stroke="#7dd3fc" strokeWidth="2" className="pad-ripple" />}
                />
              </g>
              )
            ))}

            {landingBubbles.map((bubble) => (
              <g key={bubble.id} transform={`translate(${bubble.x} ${bubble.y})`}>
                <g className={`landing-bubble landing-bubble--${bubble.tone}`}>
                  <path d="M -34 -10 C -34 -29 -18 -42 0 -42 C 18 -42 34 -29 34 -10 C 34 9 18 22 0 22 L -6 40 L -10 20 C -24 17 -34 5 -34 -10 Z" />
                  <text x="0" y="-1" textAnchor="middle" className="landing-bubble__text">
                    {bubble.label}
                  </text>
                </g>
              </g>
            ))}

            {crashEffect ? (
              <g transform={`translate(${crashEffect.x} ${crashEffect.y})`} className="crash-site">
                <g className="crash-site__plop">
                  <ellipse cx="0" cy="20" rx="18" ry="6" />
                  <ellipse cx="0" cy="20" rx="28" ry="9" />
                  <ellipse cx="0" cy="22" rx="40" ry="13" />
                </g>
                <g className="crash-site__ripples">
                  <ellipse cx="0" cy="22" rx="24" ry="8" />
                  <ellipse cx="0" cy="22" rx="36" ry="12" />
                  <ellipse cx="0" cy="24" rx="50" ry="16" />
                </g>
                <g className="crash-site__splash">
                  <path d="M -12 18 C -10 8 -6 0 -1 -4 C 2 4 5 6 8 6 C 11 -2 16 -6 22 -8 C 24 0 28 8 32 18" />
                </g>
                <g className="crash-site__droplets">
                  <circle cx="-10" cy="6" r="2.8" />
                  <circle cx="2" cy="-4" r="3.4" />
                  <circle cx="14" cy="4" r="2.2" />
                </g>
                <g className="crash-site__bubbles">
                  <circle cx="-10" cy="2" r="2.6" />
                  <circle cx="8" cy="-4" r="3.1" />
                  <circle cx="-2" cy="-14" r="2.1" />
                  <circle cx="14" cy="-18" r="2.7" />
                </g>
              </g>
            ) : null}

            <g className="ambient-dragonfly ambient-dragonfly--board" style={{ animationDuration: `${dragonflyActivity}s`, opacity: 0.56 + depthProgress * 0.28 }}>
              <DragonflyToken />
            </g>
            <g className="ambient-dragonfly ambient-dragonfly--board ambient-dragonfly--board-secondary" style={{ animationDuration: `${26 - depthProgress * 8}s`, opacity: Math.max(0, depthProgress - 0.28) * 1.25, animationDelay: "-8s" }}>
              <DragonflyToken />
            </g>

            {!crashEffect ? (
              <g className="frog-layer" style={frogLayerStyle}>
                <g transform={`scale(${frogScale})`}>
                  <ellipse className={`frog-shadow ${frogVisualState === "jumping" ? "frog-shadow--jumping" : ""} ${frogVisualState === "opening" ? "frog-shadow--opening" : ""} ${isFinalBankCelebrating ? "frog-shadow--celebrating" : ""}`} cx="0" cy="18" rx="20" ry="8" fill="#000" opacity="0.28" />
                  <g className={`frog-token ${frogVisualState === "jumping" ? "frog-token--jumping" : ""} ${frogVisualState === "opening" ? "frog-token--opening" : ""} ${frogVisualState === "crashing" ? "frog-token--crashing" : ""} ${isFinalBankCelebrating ? "frog-token--celebrating" : ""}`}>
                    <path d="M-12,8 Q-30,-5 -22,22 Q-10,25 -5,12" fill="#15803d" stroke="#14532d" strokeWidth="2.5" />
                    <path d="M10,10 Q25,-5 28,22 Q18,25 15,12" fill="#15803d" stroke="#14532d" strokeWidth="2.5" />
                    <ellipse cx="0" cy="0" rx="24" ry="16" fill="#22c55e" stroke="#14532d" strokeWidth="2.5" />
                    <ellipse cx="5" cy="5" rx="16" ry="8" fill="#86efac" />
                    <g transform="translate(-8, -16)">
                      <circle cx="0" cy="0" r="8" fill="#fff" stroke="#14532d" strokeWidth="2" />
                      <circle cx="2" cy="-1" r="3" fill="#000" />
                    </g>
                    <g transform="translate(10, -18)">
                      <circle cx="0" cy="0" r="10" fill="#fff" stroke="#14532d" strokeWidth="2.5" />
                      <circle cx="3" cy="-1" r="4" fill="#000" />
                      <circle cx="1" cy="-3" r="1.5" fill="#fff" />
                    </g>
                  </g>
                </g>
              </g>
            ) : null}
          </g>
              </svg>

              {crashEffect ? (
                <div
                  className="crash-reveal"
                  style={{
                    ["--crash-origin-x" as string]: `${crashEffect.revealOriginX}%`,
                    ["--crash-origin-y" as string]: `${crashEffect.revealOriginY}%`,
                  }}
                  aria-hidden="true"
                >
                  <span className="crash-reveal__wash" />
                  <span className="crash-reveal__foam" />
                  <span className="crash-reveal__mist" />
                </div>
              ) : null}

              {autoplayPanelOpen ? (
                <AutoplayPopover
                  betOptions={autoplayBetOptions}
                  settings={autoplaySettings}
                  canSave={canConfigureAutoplay}
                  onChangeBet={(nextBetAmount) => setAutoplaySettings((currentSettings) => ({ ...currentSettings, betAmount: nextBetAmount }))}
                  onChangePlayCount={(playCount) => setAutoplaySettings((currentSettings) => ({ ...currentSettings, playCount }))}
                  onChangeRiskProfile={(riskProfile) => setAutoplaySettings((currentSettings) => ({ ...currentSettings, riskProfile }))}
                  onChangeCashoutMultiplier={(cashoutMultiplier) => setAutoplaySettings((currentSettings) => ({
                    ...currentSettings,
                    cashoutMultiplier: clampAutoplayCashoutMultiplier(cashoutMultiplier),
                  }))}
                  onClose={() => setAutoplayPanelOpen(false)}
                  onSave={handleAutoplaySave}
                />
              ) : null}

              {roundResultPresentation ? <RoundResultPresentation {...roundResultPresentation} onAcknowledge={handleResultAcknowledge} isBusy={isBusy} /> : null}

              <div className="stage-hud stage-hud--bottom">
                <div className="bet-panel bet-panel--combined">
                  <div className="bet-panel__toolbar">
                    <label className="bet-input">
                      <span>Bet Amount</span>
                      <div className="bet-input__field">
                        <span>$</span>
                        <input
                          type="number"
                          min={betConfig.min}
                          step={betConfig.step}
                          value={betAmount}
                          onChange={(event) => changeBet(Number(event.target.value))}
                          disabled={!canEditBetAmount}
                        />
                        <div className="bet-stepper">
                          <button type="button" className="bet-stepper__button" onClick={increaseBet} disabled={!canEditBetAmount} aria-label="Increase bet amount">
                            <svg viewBox="0 0 16 16" aria-hidden="true">
                              <path d="M3 10.5 8 5.5l5 5" />
                            </svg>
                          </button>
                          <button type="button" className="bet-stepper__button" onClick={decreaseBet} disabled={!canEditBetAmount} aria-label="Decrease bet amount">
                            <svg viewBox="0 0 16 16" aria-hidden="true">
                              <path d="M3 5.5 8 10.5l5-5" />
                            </svg>
                          </button>
                        </div>
                      </div>
                    </label>

                    <button
                      type="button"
                      className={`autoplay-launch ${isAutoplayActive ? "autoplay-launch--active" : ""}`}
                      onClick={() => {
                        if (isAutoplayActive) {
                          stopAutoplay();
                          return;
                        }

                        setAutoplayPanelOpen(true);
                      }}
                      disabled={!autoplayButtonEnabled}
                      aria-label={isAutoplayActive ? `Stop autoplay with ${autoplayRuntime.remaining} plays remaining` : "Open autoplay settings"}
                      title={isAutoplayActive ? "Stop autoplay" : "Autoplay"}
                    >
                      <svg viewBox="0 0 24 24" className="autoplay-launch__icon" aria-hidden="true">
                        <path d="M7 6c3.8-2.8 9.2-2.4 12.5 1.1M19 6v4h-4" />
                        <path d="M17 18c-3.8 2.8-9.2 2.4-12.5-1.1M5 18v-4h4" />
                        <circle cx="12" cy="12" r="3.2" />
                      </svg>
                      <span>{autoplayButtonLabel}</span>
                    </button>
                  </div>

                  <div className="action-cluster action-cluster--floating bet-panel__actions">
                    {!isAutoplayActive && isBetPlacedPhase ? (
                      <button className="cancel-button" onClick={handleCancelBet} disabled={isBusy || isMaxWinSequenceActive}>
                        Cancel Bet
                      </button>
                    ) : null}
                    {showMainAction ? (
                      <button className={mainActionClassName} onClick={handleMainAction} disabled={isBusy || isMaxWinSequenceActive}>
                        {mainButtonLabel}
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>

              <button className="debug-fab" onClick={() => setDebugDrawerOpen(true)} aria-label="Open math debug panel">
                <svg viewBox="0 0 24 24" className="hud-button__icon" aria-hidden="true">
                  <path d="M8 2h8l1 3h3v4h-2.2a6.7 6.7 0 0 1 0 6H20v4h-3l-1 3H8l-1-3H4v-4h2.2a6.7 6.7 0 0 1 0-6H4V5h3l1-3zm4 6.2A3.8 3.8 0 1 0 12 16a3.8 3.8 0 0 0 0-7.8z" fill="currentColor" />
                </svg>
              </button>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}

export default App;
