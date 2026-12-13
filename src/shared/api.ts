// Shapes exchanged between the browser and the Worker.
import type { Mode, Target, Tier } from './engine.ts';

export interface SlotInfo {
  slot: number;
  target: Target;
  hint: string;
}

export interface TopAnswer {
  name: string;
  pct: number;
  mine: boolean;
}

/** One prompt the player has started. `answer` is missing until they answer it. */
export interface SlotProgress {
  slot: number;
  target: Target;
  mode: Mode | null; // the mode it was scored under (prompt 5: the player's choice)
  wager: number;
  question: string;
  answer?: {
    name: string;
    base: number;
    points: number;
    brave: boolean;
    wagerResult: number;
    totalAfter: number;
    pct: number; // blended share of players giving this answer, in percent
    sameCount: number; // real players who gave it today (including you)
    tier: Tier;
    top: TopAnswer[];
  };
}

export interface DayState {
  n: number; // puzzle number
  todayN: number;
  isToday: boolean;
  final: boolean; // the day is over: scores are locked
  nextResetAt: string; // ISO time of the next UK midnight
  players: number; // real players who finished today
  slots: SlotInfo[];
  progress: SlotProgress[];
  total: number;
  wagerCap: number;
  percentile: number | null; // share of finished players you beat, 0-100, once you finish
}

export interface StartRequest {
  device: string;
  n: number;
  slot: number;
  wager: number;
  choice?: Mode;
}

export interface AnswerRequest {
  device: string;
  n: number;
  slot: number;
  text: string;
}

export type AnswerResponse =
  | { status: 'invalid' }
  | { status: 'confirm'; suggestion: string }
  | { status: 'ok'; corrected: string | null; state: DayState };
