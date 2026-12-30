export interface Term { id: string; term: string; alts: string[]; def: string; icon: string; note?: string }
export interface Quiz { id: string; q: string; answer: string; wrong: string[]; why: string }
export interface Fill { id: string; text: string; answer: string; wrong: string[]; why: string }
export interface Cmd { id: string; prompt: string; accept: string[]; wrong: string[]; why: string }
export interface Order { id: string; title: string; steps: string[]; why: string }
export interface Sort { id: string; title: string; buckets: { name: string; items: string[] }[] }
export interface Scenario { title: string; steps: { text: string; answer: string; wrong: string[]; why: string }[] }
export interface Tip { title: string; html: string }
export interface Story { title: string; lines: string[]; checks: { text: string; answer: boolean; why: string }[] }

export interface Lesson {
  id: string; icon: string; title: string; goal: string;
  terms: Term[]; quizzes: Quiz[]; fills: Fill[]; cmds: Cmd[]; orders: Order[]; sorts: Sort[]; scenarios: Scenario[]; tips: Tip[];
}

export type ToolId = 'subnet' | 'ports' | 'binary' | 'chmod' | 'firewall' | 'cipher' | 'hash' | 'pubkey' | 'phish' | 'interview';

export interface Unit {
  n: number; title: string; sub: string; color: string; icon: string; can: string[]; lessons: Lesson[]; story: Story; tools: ToolId[];
}

export type Ex =
  | { kind: 'tip'; tip: Tip }
  | { kind: 'teach'; term: Term }
  | { kind: 'mcq'; mode: 'def' | 'term'; term: Term; options: Term[] }
  | { kind: 'type'; term: Term }
  | { kind: 'match'; terms: Term[] }
  | { kind: 'quiz'; quiz: Quiz }
  | { kind: 'fill'; fill: Fill }
  | { kind: 'cmd'; cmd: Cmd; typed: boolean }
  | { kind: 'order'; order: Order }
  | { kind: 'sort'; sort: Sort }
  | { kind: 'scenario'; sc: Scenario }
  | { kind: 'story'; story: Story }
  | { kind: 'truefalse'; story: Story; idx: number };

export interface Result {
  correct: boolean;
  note?: string;
  answer?: string;
  explain?: string;
  items: { id: string; ok: boolean }[];
}

export interface ItemState { box: number; due: number; seen: number; right: number; wrong: number; last: number }
export interface LessonState { level: number; best: number }
export interface SaveState {
  version: 1;
  xp: number;
  daily: Record<string, number>;
  streak: number;
  bestStreak: number;
  lastDay: string | null;
  lessons: Record<string, LessonState>;
  units: Record<number, { passed: boolean; score: number }>;
  stories: Record<number, boolean>;
  items: Record<string, ItemState>;
  answers: { total: number; correct: number };
  seconds: number;
  settings: { sound: boolean; unlockAll: boolean; dailyGoal: number };
}
