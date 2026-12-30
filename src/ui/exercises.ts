import type { Ex, Result } from '../types';
import { sfx } from '../engine/audio';
import { gradeCmd, gradeTerm, shuffle } from '../engine/text';
import { h } from './dom';

export interface ExCtx { setReady(r: boolean): void; submit(): void }

export interface ExView {
  el: HTMLElement;
  /** graded: Check button; info: Continue; self: Continue enabled by the exercise. */
  mode: 'graded' | 'info' | 'self';
  check(): Result;
  onKey?(e: KeyboardEvent): boolean;
  focus?(): void;
}

const title = (text: string, sub?: string) => h('div', { class: 'ex-title' }, h('h2', null, text), sub ? h('p', { class: 'ex-sub' }, sub) : null);
const mascot = (text: Node | string) => h('div', { class: 'mascot-row' }, h('div', { class: 'mascot' }, '🦊'), h('div', { class: 'bubble' }, text));
const info = (el: HTMLElement): ExView => ({ mode: 'info', el, check: () => ({ correct: true, items: [] }) });

/** Text with `code` spans rendered as code. */
export function rich(text: string): (Node | string)[] {
  return text.split('`').map((part, i) => (i % 2 ? h('code', null, part) : part));
}

export function textInput(ctx: ExCtx, placeholder: string, mono = false) {
  const input = h('input', { class: 'answer-input' + (mono ? ' mono' : ''), placeholder, 'aria-label': placeholder, spellcheck: 'false', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off' });
  input.addEventListener('input', () => ctx.setReady(input.value.trim().length > 0));
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    e.stopPropagation();
    if (input.value.trim() || input.disabled) ctx.submit();
  });
  return input;
}

export function choiceGrid<T>(items: T[], render: (t: T) => (Node | string)[], onPick: (t: T, i: number) => void, cls = 'choices') {
  let selected = -1;
  const btns = items.map((t, i) => h('button', { class: 'choice', onclick: () => select(i) }, h('span', { class: 'kbd' }, String(i + 1)), h('span', null, render(t))));
  function select(i: number) {
    selected = i;
    btns.forEach((b, j) => b.classList.toggle('selected', j === i));
    sfx('tap');
    onPick(items[i], i);
  }
  return {
    el: h('div', { class: cls }, btns),
    get selected() { return selected; },
    mark(correct: number) {
      btns.forEach((b, j) => {
        b.disabled = true;
        if (j === correct) b.classList.add('right');
        else if (j === selected) b.classList.add('wrong');
      });
    },
    onKey(e: KeyboardEvent) {
      const n = Number(e.key);
      if (!(n >= 1 && n <= items.length)) return false;
      select(n - 1);
      return true;
    },
  };
}

/** Any "pick the one right option" exercise. */
function pick(ctx: ExCtx, id: string, head: HTMLElement[], answer: string, wrong: string[], why: string, opts: { onPick?: (o: string) => void; full?: string; mono?: boolean } = {}): ExView {
  const options = shuffle([answer, ...wrong]);
  const grid = choiceGrid(options, (o) => (opts.mono ? [h('code', null, o)] : rich(o)), (o) => {
    opts.onPick?.(o);
    ctx.setReady(true);
  });
  return {
    mode: 'graded',
    el: h('div', { class: 'ex' }, head, grid.el),
    onKey: (e) => grid.onKey(e),
    check: () => {
      const ok = options[grid.selected] === answer;
      grid.mark(options.indexOf(answer));
      return { correct: ok, answer: opts.full ?? answer, explain: why, items: [{ id, ok }] };
    },
  };
}

export function renderEx(ex: Ex, ctx: ExCtx): ExView {
  switch (ex.kind) {
    case 'tip':
      return info(h('div', { class: 'ex tip-card' }, h('div', { class: 'tip-badge' }, '💡 Key idea'), h('h2', null, ex.tip.title), h('div', { class: 'tip-body', html: ex.tip.html })));

    case 'teach': {
      const t = ex.term;
      return info(
        h('div', { class: 'ex teach' }, h('div', { class: 'new-badge' }, '✨ New concept'),
          h('div', { class: 'teach-card' },
            h('div', { class: 'teach-emoji' }, t.icon),
            h('div', { class: 'teach-pl' }, t.term),
            t.alts.length ? h('div', { class: 'teach-alt' }, 'also: ' + t.alts.join(', ')) : null,
            h('div', { class: 'teach-en' }, rich(t.def)),
            t.note ? h('div', { class: 'teach-note' }, 'ℹ️ ', rich(t.note)) : null)),
      );
    }

    case 'mcq': {
      const t = ex.term, byDef = ex.mode === 'def';
      const show = (o: typeof t) => (byDef ? o.def : o.term);
      const head = byDef ? [title('What is this?'), mascot(h('b', null, `${t.icon} ${t.term}`))] : [title('Which term fits?'), mascot(h('span', null, rich(t.def)))];
      return pick(ctx, t.id, head, show(t), ex.options.filter((o) => o.id !== t.id).map(show), t.note ?? '', { full: `${t.term}: ${t.def}` });
    }

    case 'type': {
      const t = ex.term;
      const inp = textInput(ctx, 'Type the term…');
      const letters = t.term.replace(/[A-Za-z0-9]/g, '•');
      return {
        mode: 'graded',
        el: h('div', { class: 'ex' }, title('Name it', `Shape: ${t.term[0]}${letters.slice(1)}`), mascot(h('span', null, rich(t.def))), h('div', { class: 'input-wrap' }, inp)),
        focus: () => inp.focus(),
        check: () => {
          const g = gradeTerm(inp.value, [t.term, ...t.alts]);
          inp.readOnly = true;
          return { correct: g.ok, note: g.note, answer: t.term, explain: t.note, items: [{ id: t.id, ok: g.ok }] };
        },
      };
    }

    case 'match':
      return matchView(ex.terms.map((t) => ({ id: t.id, left: t.term, right: t.def })), ctx);

    case 'quiz': {
      const q = ex.quiz;
      return pick(ctx, q.id, [title('Think it through'), h('div', { class: 'quiz-q' }, rich(q.q))], q.answer, q.wrong, q.why);
    }

    case 'fill': {
      const f = ex.fill;
      const [before, after] = f.text.split('___');
      const blank = h('span', { class: 'fill-blank' }, '\u00a0');
      const head = [title('Fill in the blank'), h('div', { class: 'fill-sentence' }, rich(before), blank, rich(after))];
      return pick(ctx, f.id, head, f.answer, f.wrong, f.why, {
        full: f.text.replace('___', f.answer).replace(/`/g, ''),
        onPick: (o) => {
          blank.textContent = o;
          blank.classList.add('filled');
        },
      });
    }

    case 'cmd': {
      const c = ex.cmd;
      const prompt = h('div', { class: 'quiz-q' }, rich(c.prompt));
      if (!ex.typed) return pick(ctx, c.id, [title('Pick the command'), prompt], c.accept[0], c.wrong, c.why, { mono: true });
      const inp = textInput(ctx, 'Type the command…', true);
      return {
        mode: 'graded',
        el: h('div', { class: 'ex' }, title('Type the command'), prompt, h('div', { class: 'term-box' }, h('span', { class: 'term-ps' }, '$'), inp)),
        focus: () => inp.focus(),
        check: () => {
          const ok = gradeCmd(inp.value, c.accept);
          inp.readOnly = true;
          return { correct: ok, answer: c.accept[0], explain: c.why, items: [{ id: c.id, ok }] };
        },
      };
    }

    case 'order': return orderView(ex.order, ctx);
    case 'sort': return sortView(ex.sort, ctx);
    case 'scenario': return scenarioView(ex.sc, ctx);

    case 'story':
      return info(
        h('div', { class: 'ex story' }, h('div', { class: 'tip-badge' }, '🗂️ Case file'), h('h2', null, ex.story.title),
          h('p', { class: 'muted small' }, 'Fictional case. Read it closely: the questions that follow test what happened and why.'),
          h('div', { class: 'story-lines' }, ex.story.lines.map((l) => h('div', { class: 'story-line' }, h('div', null, rich(l)))))),
      );

    case 'truefalse': {
      const c = ex.story.checks[ex.idx];
      const grid = choiceGrid([true, false], (v) => [v ? '✅ True' : '❌ False'], () => ctx.setReady(true), 'choices two');
      return {
        mode: 'graded',
        el: h('div', { class: 'ex' }, title('True or false?', `About “${ex.story.title}”`), mascot(h('span', null, rich(c.text))), grid.el),
        onKey: (e) => grid.onKey(e),
        check: () => {
          const ok = (grid.selected === 0) === c.answer;
          grid.mark(c.answer ? 0 : 1);
          return { correct: ok, answer: c.answer ? 'True' : 'False', explain: c.why, items: [] };
        },
      };
    }
  }
}

function matchView(pairs: { id: string; left: string; right: string }[], ctx: ExCtx): ExView {
  const mistakes = new Set<number>();
  let done = 0;
  const sel = [-1, -1];
  const cols: HTMLButtonElement[][] = [[], []];
  function tap(side: 0 | 1, i: number) {
    sel[side] = i;
    cols[side].forEach((b, j) => b.classList.toggle('selected', j === i));
    if (sel[0] < 0 || sel[1] < 0) return;
    const [a, b] = sel;
    const both = [cols[0][a], cols[1][b]];
    sel[0] = sel[1] = -1;
    if (a === b) {
      both.forEach((x) => {
        x.classList.remove('selected');
        x.classList.add('matched');
        x.disabled = true;
      });
      const all = ++done === pairs.length;
      sfx(all ? 'right' : 'pop');
      if (all) ctx.setReady(true);
    } else {
      sfx('wrong');
      mistakes.add(a).add(b);
      both.forEach((x) => {
        x.classList.add('shake', 'wrong');
        setTimeout(() => x.classList.remove('shake', 'wrong', 'selected'), 450);
      });
    }
  }
  pairs.forEach((p, i) => {
    cols[0][i] = h('button', { class: 'choice match-btn', onclick: () => tap(0, i) }, h('b', null, p.left));
    cols[1][i] = h('button', { class: 'choice match-btn def', onclick: () => tap(1, i) }, h('span', null, rich(p.right)));
  });
  const col = (side: 0 | 1) => h('div', { class: 'match-col' }, shuffle(cols[side]));
  return {
    mode: 'self',
    el: h('div', { class: 'ex' }, title('Match the pairs', 'Tap a term, then its meaning'), h('div', { class: 'match-grid' }, col(0), col(1))),
    check: () => ({ correct: !mistakes.size, items: pairs.map((p, i) => ({ id: p.id, ok: !mistakes.has(i) })) }),
  };
}

function orderView(o: Extract<Ex, { kind: 'order' }>['order'], ctx: ExCtx): ExView {
  let start = shuffle(o.steps);
  while (start.every((s, i) => s === o.steps[i])) start = shuffle(o.steps);
  const chosen: string[] = [];
  const answer = h('ol', { class: 'order-answer' });
  const bank = h('div', { class: 'order-bank' });
  let locked = false;
  function draw() {
    answer.replaceChildren(...chosen.map((s, i) => h('li', null, h('button', { class: 'chip', title: 'Remove', onclick: () => { if (!locked) { chosen.splice(i, 1); draw(); } } }, rich(s)))));
    if (!chosen.length) answer.append(h('p', { class: 'muted small' }, 'Tap the steps below in the right order. Tap a placed step to take it back.'));
    bank.replaceChildren(...start.filter((s) => !chosen.includes(s)).map((s) => h('button', { class: 'chip', onclick: () => { sfx('tap'); chosen.push(s); draw(); } }, rich(s))));
    ctx.setReady(chosen.length === start.length);
  }
  draw();
  return {
    mode: 'graded',
    el: h('div', { class: 'ex' }, title('Put it in order'), h('div', { class: 'quiz-q' }, rich(o.title)), answer, bank),
    check: () => {
      locked = true;
      const ok = chosen.every((s, i) => s === o.steps[i]);
      answer.querySelectorAll('.chip').forEach((c, i) => c.classList.add(chosen[i] === o.steps[i] ? 'right' : 'wrong'));
      return { correct: ok, answer: o.steps.map((s, i) => `${i + 1}. ${s}`).join('  ').replace(/`/g, ''), explain: o.why, items: [{ id: o.id, ok }] };
    },
  };
}

function sortView(s: Extract<Ex, { kind: 'sort' }>['sort'], ctx: ExCtx): ExView {
  const cards = shuffle(s.buckets.flatMap((b, bi) => b.items.map((text) => ({ text, bi }))));
  let i = 0, mistakes = 0;
  const card = h('div', { class: 'sort-card' });
  const lists = s.buckets.map(() => h('ul'));
  const btns = s.buckets.map((b, bi) => h('button', { class: 'choice sort-bucket', onclick: () => drop(bi) }, h('span', null, h('b', null, b.name), lists[bi])));
  function drop(bi: number) {
    if (i >= cards.length) return;
    const c = cards[i];
    const ok = c.bi === bi;
    sfx(ok ? 'pop' : 'wrong');
    if (!ok) mistakes++;
    lists[c.bi].append(h('li', { class: ok ? '' : 'missed' }, rich(c.text)));
    btns[bi].classList.toggle('shake', !ok);
    setTimeout(() => btns[bi].classList.remove('shake'), 450);
    i++;
    draw();
  }
  function draw() {
    if (i < cards.length) return card.replaceChildren(...rich(cards[i].text));
    card.replaceChildren(mistakes ? `Sorted. ${mistakes} went to the right place only after a miss (in red).` : '🎉 All sorted correctly!');
    btns.forEach((b) => (b.disabled = true));
    ctx.setReady(true);
  }
  draw();
  return {
    mode: 'self',
    el: h('div', { class: 'ex' }, title('Sort them', s.title), card, h('div', { class: 'choices two' }, btns)),
    onKey: (e) => {
      const n = Number(e.key);
      if (!(n >= 1 && n <= btns.length)) return false;
      drop(n - 1);
      return true;
    },
    check: () => ({ correct: !mistakes, items: [{ id: s.id, ok: !mistakes }] }),
  };
}

function scenarioView(sc: Extract<Ex, { kind: 'scenario' }>['sc'], ctx: ExCtx): ExView {
  let mistakes = 0;
  const log = h('div', { class: 'chat' });
  const opts = h('div', { class: 'chat-options' });
  const bubble = (who: string, avatar: string, text: string, me = false) => {
    const row = h('div', { class: 'chat-row' + (me ? ' me' : '') }, h('div', { class: 'chat-avatar' }, avatar), h('div', { class: 'chat-bubble' }, h('div', { class: 'chat-who' }, who), h('div', null, rich(text))));
    log.append(row);
  };
  function run(i: number) {
    const s = sc.steps[i];
    if (!s) {
      opts.replaceChildren(h('div', { class: 'muted center' }, mistakes ? `Scenario finished with ${mistakes} misstep(s).` : '🎉 Handled perfectly!'));
      return ctx.setReady(true);
    }
    bubble('Situation', '📟', s.text);
    opts.replaceChildren(
      h('div', { class: 'muted small' }, 'What do you do?'),
      ...shuffle([s.answer, ...s.wrong]).map((c) => {
        const btn = h('button', { class: 'choice', onclick: () => {
          if (c === s.answer) {
            sfx('right');
            bubble('You', '🧑‍💻', c, true);
            bubble('Mentor', '🦊', s.why);
            run(i + 1);
            (opts.lastElementChild ?? opts).scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          } else {
            mistakes++;
            sfx('wrong');
            btn.classList.add('shake', 'wrong');
            btn.disabled = true;
            btn.append(h('span', { class: 'hint-inline' }, 'not the best move'));
          }
        } }, h('span', null, rich(c)));
        return btn;
      }),
    );
  }
  run(0);
  return { mode: 'self', el: h('div', { class: 'ex' }, title('Scenario', sc.title), log, opts), check: () => ({ correct: !mistakes, items: [] }) };
}
