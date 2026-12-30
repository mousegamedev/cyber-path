import type { Cmd, Fill, Lesson, Order, Quiz, Sort, Term, Unit } from '../types';
import { UNITS_1 } from './units1';
import { UNITS_2 } from './units2';
import { UNITS_3 } from './units3';

export const UNITS: Unit[] = [...UNITS_1, ...UNITS_2, ...UNITS_3];

export type ItemRef = { unit: Unit; lesson: Lesson } & (
  | { type: 'term'; term: Term } | { type: 'quiz'; quiz: Quiz } | { type: 'fill'; fill: Fill }
  | { type: 'cmd'; cmd: Cmd } | { type: 'order'; order: Order } | { type: 'sort'; sort: Sort }
);

export const lessonById = new Map<string, { unit: Unit; lesson: Lesson }>();
export const itemById = new Map<string, ItemRef>();

function add(id: string, ref: ItemRef) {
  if (itemById.has(id)) throw new Error(`Duplicate item ${id} in ${ref.lesson.id}`);
  itemById.set(id, ref);
}

for (const unit of UNITS) {
  for (const lesson of unit.lessons) {
    if (lessonById.has(lesson.id)) throw new Error('Duplicate lesson ' + lesson.id);
    const at = { unit, lesson };
    lessonById.set(lesson.id, at);
    lesson.terms.forEach((term) => add(term.id, { ...at, type: 'term', term }));
    lesson.quizzes.forEach((quiz) => add(quiz.id, { ...at, type: 'quiz', quiz }));
    lesson.fills.forEach((fill) => add(fill.id, { ...at, type: 'fill', fill }));
    lesson.cmds.forEach((cmd) => add(cmd.id, { ...at, type: 'cmd', cmd }));
    lesson.orders.forEach((order) => add(order.id, { ...at, type: 'order', order }));
    lesson.sorts.forEach((sort) => add(sort.id, { ...at, type: 'sort', sort }));
  }
}

export const ALL_TERMS: Term[] = UNITS.flatMap((u) => u.lessons.flatMap((l) => l.terms));
export const unitTerms = (u: Unit): Term[] => u.lessons.flatMap((l) => l.terms);
export const unitById = (n: number) => UNITS.find((u) => u.n === n);
export function termUnit(id: string): Unit {
  return itemById.get(id)!.unit;
}
