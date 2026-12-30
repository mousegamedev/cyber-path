// Compact helpers for writing course content. Exercises are generated from this data.
import type { Cmd, Fill, Lesson, Order, Quiz, Scenario, Sort, Story, Term, Tip } from '../types';

/** Short stable hash, so saved progress survives reordering of the content. */
function hash(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/** "Term; accepted alternative | definition | icon | note" */
export function W(src: string): Term {
  const [names, def, icon, note] = src.split(' | ').map((x) => x.trim());
  const [term, ...alts] = names.split(';').map((x) => x.trim());
  if (!def || !icon) throw new Error('Bad term: ' + src);
  return { id: 't:' + hash(term), term, alts, def, icon, note };
}
export const Q = (q: string, answer: string, wrong: string[], why = ''): Quiz => ({ id: 'q:' + hash(q), q, answer, wrong, why });
/** Text with ___ where the answer goes. */
export function F(text: string, answer: string, wrong: string[], why = ''): Fill {
  if (!text.includes('___')) throw new Error('Fill without a blank: ' + text);
  return { id: 'f:' + hash(text), text, answer, wrong, why };
}
/** First accepted form is the one shown. */
export const K = (prompt: string, accept: string | string[], wrong: string[], why = ''): Cmd => ({
  id: 'c:' + hash(prompt), prompt, accept: Array.isArray(accept) ? accept : [accept], wrong, why,
});
export const O = (title: string, steps: string[], why = ''): Order => ({ id: 'o:' + hash(title), title, steps, why });
export const B = (title: string, buckets: Record<string, string[]>): Sort => ({
  id: 'b:' + hash(title), title, buckets: Object.entries(buckets).map(([name, items]) => ({ name, items })),
});
/** Scenario steps: [situation, best action, worse actions, why] */
export const X = (title: string, ...steps: [string, string, string[], string][]): Scenario => ({
  title, steps: steps.map(([text, answer, wrong, why]) => ({ text, answer, wrong, why })),
});
export const T = (title: string, html: string): Tip => ({ title, html });
/** Checks start with "+ " (true) or "- " (false): "+ statement | why" */
export const R = (title: string, lines: string[], ...checks: string[]): Story => ({
  title, lines,
  checks: checks.map((c) => {
    const [text, why = ''] = c.slice(2).split(' | ');
    return { text, answer: c[0] === '+', why };
  }),
});
export function L(id: string, icon: string, title: string, goal: string, parts: Partial<Omit<Lesson, 'id' | 'icon' | 'title' | 'goal'>>): Lesson {
  return { id, icon, title, goal, terms: [], quizzes: [], fills: [], cmds: [], orders: [], sorts: [], scenarios: [], tips: [], ...parts };
}
export function table(head: string[], rows: string[][]): string {
  return `<div class="gscroll"><table class="gtable"><tr>${head.map((x) => `<th>${x}</th>`).join('')}</tr>${rows
    .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</table></div>`;
}
