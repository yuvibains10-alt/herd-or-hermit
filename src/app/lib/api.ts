import type { AnswerResponse, DayState } from '../../shared/api.ts';
import type { Mode } from '../../shared/engine.ts';
import { deviceId } from './storage.ts';

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { ...init, headers: { 'content-type': 'application/json' } });
  const body = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status})`);
  return body as T;
}

export const getDay = (n?: number) =>
  call<DayState>(`/api/day?device=${deviceId()}${n ? `&n=${n}` : ''}`);

export const startSlot = (n: number, slot: number, wager: number, choice?: Mode) =>
  call<DayState>('/api/start', { method: 'POST', body: JSON.stringify({ device: deviceId(), n, slot, wager, choice }) });

export const answerSlot = (n: number, slot: number, text: string) =>
  call<AnswerResponse>('/api/answer', { method: 'POST', body: JSON.stringify({ device: deviceId(), n, slot, text }) });
