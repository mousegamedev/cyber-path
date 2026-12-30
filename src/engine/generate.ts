import type { Ex, Lesson, Term, Unit } from '../types';
import { ALL_TERMS, itemById, unitTerms } from '../data/course';
import { item } from './store';
import { sample, shuffle } from './text';

function mcq(term: Term, pools: Term[][], mode: 'def' | 'term'): Ex {
  const out: Term[] = [];
  for (const pool of pools) for (const c of shuffle(pool)) if (out.length < 3 && c.id !== term.id && !out.includes(c)) out.push(c);
  return { kind: 'mcq', mode, term, options: shuffle([term, ...out]) };
}

const typeable = (t: Term) => t.term.length <= 24;
const produce = (t: Term, pools: Term[][]): Ex => (typeable(t) ? { kind: 'type', term: t } : mcq(t, pools, 'term'));

function chunk<T>(a: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < a.length; i += n) out.push(a.slice(i, i + n));
  // Avoid a lonely last item: fold it into the previous chunk.
  if (out.length > 1 && out[out.length - 1].length === 1) out[out.length - 2].push(...out.pop()!);
  return out;
}

/** Alternate between groups so similar exercises don't come in long runs. */
function interleave(groups: Ex[][]): Ex[] {
  const qs = groups.map((g) => g.slice());
  const out: Ex[] = [];
  while (qs.some((q) => q.length)) for (const q of qs) if (q.length) out.push(q.shift()!);
  return out;
}

const matchOf = (terms: Term[]): Ex => ({ kind: 'match', terms: sample(terms, Math.min(4, terms.length)) });

function applied(l: Lesson, typed: boolean): Ex[][] {
  return [
    l.quizzes.map((quiz) => ({ kind: 'quiz', quiz }) as Ex),
    [...l.fills.map((fill) => ({ kind: 'fill', fill }) as Ex), ...l.cmds.map((cmd) => ({ kind: 'cmd', cmd, typed }) as Ex)],
    [...l.orders.map((order) => ({ kind: 'order', order }) as Ex), ...l.sorts.map((sort) => ({ kind: 'sort', sort }) as Ex)],
  ];
}

/** level 0 = Learn, 1 = Practice, 2 = Mastery */
export function buildLesson(u: Unit, l: Lesson, level: number): Ex[] {
  const pools = [l.terms, unitTerms(u), ALL_TERMS];
  const ex: Ex[] = [];
  const scenarios = l.scenarios.map((sc) => ({ kind: 'scenario', sc }) as Ex);
  if (level === 0) {
    l.tips.slice(0, 1).forEach((tip) => ex.push({ kind: 'tip', tip }));
    for (const c of chunk(l.terms, 3)) {
      c.forEach((term) => ex.push({ kind: 'teach', term }));
      shuffle(c).forEach((t) => ex.push(mcq(t, pools, 'def')));
    }
    if (l.terms.length >= 3) ex.push(matchOf(l.terms));
    l.tips.slice(1).forEach((tip) => ex.push({ kind: 'tip', tip }));
    ex.push(...interleave([...applied(l, false), sample(l.terms, 2).map((t) => mcq(t, pools, 'term'))]), ...scenarios);
    return ex;
  }
  const recall = shuffle(l.terms).map((t, i) => (level === 2 || i % 2 ? produce(t, pools) : mcq(t, pools, 'term')));
  if (level === 1) {
    l.terms.filter((t) => !item(t.id)).forEach((term) => ex.push({ kind: 'teach', term }));
    if (l.terms.length >= 3) ex.push(matchOf(l.terms));
  }
  ex.push(...interleave([recall, ...applied(l, true)]), ...scenarios);
  return ex;
}

export function buildCheckpoint(u: Unit): Ex[] {
  const terms = unitTerms(u);
  const pools = [terms, ALL_TERMS];
  const get = (pick: (l: Lesson) => Ex[], n: number) => sample(u.lessons.flatMap(pick), n);
  const picked = sample(terms, 7);
  return shuffle([
    ...picked.slice(0, 4).map((t) => mcq(t, pools, 'term')),
    ...picked.slice(4).map((t) => produce(t, pools)),
    ...get((l) => l.quizzes.map((quiz) => ({ kind: 'quiz', quiz })), 5),
    ...get((l) => l.fills.map((fill) => ({ kind: 'fill', fill })), 2),
    ...get((l) => l.cmds.map((cmd) => ({ kind: 'cmd', cmd, typed: false })), 2),
    ...get((l) => [...l.orders.map((order) => ({ kind: 'order', order }) as Ex), ...l.sorts.map((sort) => ({ kind: 'sort', sort }) as Ex)], 2),
  ]);
}

export function buildStory(u: Unit): Ex[] {
  return [{ kind: 'story', story: u.story }, ...u.story.checks.map((_, idx) => ({ kind: 'truefalse', story: u.story, idx }) as Ex)];
}

/** Spaced review. Harder question types appear as an item gets stronger. */
export function buildReview(ids: string[], max = 16): Ex[] {
  const ex: Ex[] = [];
  for (const id of ids) {
    if (ex.length >= max) break;
    const ref = itemById.get(id);
    if (!ref) continue; // content that no longer exists
    const box = item(id)?.box ?? 0;
    if (ref.type === 'term') {
      const pools = [ref.lesson.terms, unitTerms(ref.unit), ALL_TERMS];
      ex.push(box <= 1 ? mcq(ref.term, pools, 'def') : box <= 3 ? mcq(ref.term, pools, 'term') : produce(ref.term, pools));
    } else if (ref.type === 'quiz') ex.push({ kind: 'quiz', quiz: ref.quiz });
    else if (ref.type === 'fill') ex.push({ kind: 'fill', fill: ref.fill });
    else if (ref.type === 'cmd') ex.push({ kind: 'cmd', cmd: ref.cmd, typed: box >= 2 });
    else if (ref.type === 'order') ex.push({ kind: 'order', order: ref.order });
    else ex.push({ kind: 'sort', sort: ref.sort });
  }
  return shuffle(ex);
}

export function buildTermPractice(terms: Term[]): Ex[] {
  const pools = [terms, ALL_TERMS];
  return shuffle(terms.map((t, i) => (i % 2 ? mcq(t, pools, 'term') : produce(t, pools))));
}
