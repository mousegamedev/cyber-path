import type { Term, ToolId, Unit } from '../types';
import { ALL_TERMS, UNITS, itemById, termUnit } from '../data/course';
import { sfx } from '../engine/audio';
import { buildReview, buildTermPractice } from '../engine/generate';
import {
  INTERVALS, dayKey, dueIds, exportJson, importJson, item, liveStreak, resetAll, review, save, state, strength, todayXp, weakIds,
} from '../engine/store';
import { shuffle } from '../engine/text';
import { ask, h, toast } from './dom';
import { rich } from './exercises';
import { checkpointUnlocked, lessonUnlocked, ls, nextStep, storyUnlocked, unitPassed, unitProgress, unitUnlocked } from './progress';
import { TOOL_INFO } from './tools';

const go = (hash: string) => (location.hash = hash);

// ============================================================ PATH

export function renderPath(root: HTMLElement) {
  const next = nextStep();
  const due = dueIds().length;
  const goal = state.settings.dailyGoal;
  const tx = todayXp();
  const page = h('div', { class: 'page path-page' });

  page.append(
    h(
      'div',
      { class: 'hero' },
      h('div', { class: 'hero-mascot' }, '🦊'),
      h(
        'div',
        null,
        h('h1', null, greeting()),
        h('p', { class: 'muted' }, next ? `Next up: Unit ${next.unit.n} · ${next.lesson?.title ?? (next.kind === 'story' ? 'Case file' : 'Unit checkpoint')}` : 'You have finished the whole path! Keep your memory fresh with reviews.'),
        h(
          'div',
          { class: 'goal' },
          h('div', { class: 'goal-bar' }, h('div', { class: 'goal-fill', style: { width: `${Math.min(100, (tx / goal) * 100)}%` } })),
          h('span', { class: 'small muted' }, `Daily goal: ${tx}/${goal} XP`),
        ),
      ),
    ),
  );

  if (due > 0) {
    page.append(
      h(
        'button',
        { class: 'review-callout', onclick: () => go('#review-start') },
        h('span', { class: 'rc-icon' }, '🧠'),
        h('span', null, h('b', null, `${due} item${due > 1 ? 's' : ''} ready for review`), h('br'), h('span', { class: 'small' }, 'Reviewing right before you forget is the fastest way to remember for good.')),
        h('span', { class: 'rc-go' }, 'Review →'),
      ),
    );
  }

  for (const u of UNITS) page.append(renderUnit(u, next));
  root.replaceChildren(page);
  setTimeout(() => {
    const cur = page.querySelector('.node.current');
    if (cur && cur.getBoundingClientRect().top > window.innerHeight * 0.75) cur.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, 100);
}

function greeting() {
  const hr = new Date().getHours();
  return hr < 12 ? 'Good morning, analyst' : hr < 18 ? 'Good afternoon, analyst' : 'Good evening, analyst';
}

function renderUnit(u: Unit, next: ReturnType<typeof nextStep>) {
  const unlocked = unitUnlocked(u);
  const prog = unitProgress(u);
  const banner = h(
    'div',
    { class: 'unit-banner', style: { background: u.color } },
    h(
      'div',
      null,
      h('div', { class: 'unit-label' }, `${u.icon} UNIT ${u.n}`),
      h('h2', null, u.title),
      h('div', { class: 'unit-en' }, u.sub),
      h('div', { class: 'unit-prog' }, h('div', { style: { width: `${prog * 100}%` } })),
    ),
    h('button', { class: 'guide-btn', onclick: () => go(`#guide-${u.n}`) }, '📘 Guidebook'),
  );
  const nodes = h('div', { class: 'nodes' });
  const items: { icon: string; label: string; sub: string; state: 'locked' | 'open' | 'done'; level?: number; href: string; current: boolean; kind: string }[] = [];
  for (const l of u.lessons) {
    const st = ls(l.id);
    items.push({
      icon: l.icon,
      label: l.title,
      sub: l.goal,
      state: !lessonUnlocked(u, l) ? 'locked' : st.level >= 1 ? 'done' : 'open',
      level: st.level,
      href: `#lesson-${l.id}`,
      current: next?.kind === 'lesson' && next.lesson === l,
      kind: 'lesson',
    });
  }
  items.push({
    icon: '🗂️',
    label: `Case file: ${u.story.title}`,
    sub: 'Read a short incident and judge what happened',
    state: !storyUnlocked(u) ? 'locked' : state.stories[u.n] ? 'done' : 'open',
    href: `#story-${u.n}`,
    current: next?.kind === 'story' && next.unit === u,
    kind: 'story',
  });
  items.push({
    icon: '🏆',
    label: 'Unit checkpoint',
    sub: 'Mixed test of the whole unit — score 80% to unlock the next unit',
    state: !checkpointUnlocked(u) ? 'locked' : unitPassed(u) ? 'done' : 'open',
    href: `#checkpoint-${u.n}`,
    current: next?.kind === 'checkpoint' && next.unit === u,
    kind: 'checkpoint',
  });

  items.forEach((it, i) => {
    const offset = Math.round(Math.sin(i * 0.95) * 70);
    const crowns = it.kind === 'lesson' && it.level ? '👑'.repeat(Math.min(3, it.level)) : '';
    const pop = h(
      'div',
      { class: 'node-pop' },
      h('b', null, it.label),
      h('div', { class: 'small' }, it.sub),
      it.state === 'locked'
        ? h('div', { class: 'small' }, '🔒 Complete the previous step first')
        : h(
            'button',
            { class: 'btn white', onclick: () => go(it.href) },
            it.state === 'done' ? (it.kind === 'lesson' ? (it.level! >= 3 ? 'Practise again (+XP)' : `Level up → ${['', 'Practice', 'Mastery'][Math.min(2, it.level!)]}`) : 'Do it again') : 'Start',
          ),
      it.kind === 'lesson' && it.state !== 'locked' ? h('div', { class: 'small' }, `Level ${Math.min(3, it.level ?? 0)}/3 — Learn → Practice → Mastery`) : null,
    );
    const node = h(
      'div',
      { class: 'node-wrap', style: { transform: `translateX(${offset}px)` } },
      it.current ? h('div', { class: 'start-tag' }, 'START') : null,
      h(
        'button',
        {
          class: `node ${it.state} ${it.kind}` + (it.current ? ' current' : ''),
          title: it.label,
          onclick: (e: Event) => {
            e.stopPropagation();
            document.querySelectorAll('.node-wrap.open').forEach((x) => x !== node && x.classList.remove('open'));
            node.classList.toggle('open');
            sfx('tap');
          },
        },
        h('span', null, it.state === 'locked' ? '🔒' : it.icon),
        crowns ? h('span', { class: 'crowns' }, crowns) : null,
      ),
      h('div', { class: 'node-label' }, it.label),
      pop,
    );
    nodes.append(node);
  });

  const tools = u.tools.length
    ? h('div', { class: 'unit-tools' }, h('span', { class: 'small muted' }, 'Bonus practice:'), u.tools.map((t) => h('a', { class: 'tool-chip', href: `#tool-${t}` }, `${TOOL_INFO[t].icon} ${TOOL_INFO[t].name}`)))
    : null;

  return h('section', { class: 'unit' + (unlocked ? '' : ' locked'), style: { '--unit': u.color } }, banner, tools, nodes);
}

document.addEventListener('click', () => document.querySelectorAll('.node-wrap.open').forEach((x) => x.classList.remove('open')));

// ============================================================ REVIEW HUB

export function renderReviewHub(root: HTMLElement) {
  const due = dueIds();
  const total = Object.keys(state.items).length;
  const boxes = INTERVALS.map((_, b) => Object.values(state.items).filter((i) => i.box === b).length);
  const maxBox = Math.max(1, ...boxes);
  const labels = ['new / missed', '1 day', '2 days', '4 days', '8 days', '16 days', '5 weeks', '10 weeks'];
  root.replaceChildren(
    h(
      'div',
      { class: 'page' },
      h('h1', null, '🧠 Review'),
      h('p', { class: 'muted' }, 'Spaced repetition: each time you remember something, the gap before you see it again grows (1 → 2 → 4 → 8 days…). Miss it, and it comes back soon. Reviews mix topics from all units — this “interleaving” makes memories more flexible.'),
      h(
        'div',
        { class: 'review-cards' },
        reviewCard('⏰', 'Due now', `${due.length} item(s)`, 'Start review', due.length > 0, () => go('#review-start')),
        reviewCard('🎯', 'Weakest items', 'The concepts you miss most', 'Practise', total > 0, () => go('#review-weak')),
        reviewCard('🔀', 'Mixed practice', 'Random items you have learned', 'Shuffle', total > 0, () => go('#review-mixed')),
      ),
      h('h2', null, 'Memory strength'),
      total
        ? h(
            'div',
            { class: 'boxes' },
            boxes.map((n, b) =>
              h('div', { class: 'box-col' }, h('div', { class: 'box-bar-wrap' }, h('div', { class: 'box-bar', style: { height: `${(n / maxBox) * 100}%` } })), h('div', { class: 'box-n' }, String(n)), h('div', { class: 'box-label' }, labels[b])),
            ),
          )
        : h('p', { class: 'muted' }, 'Finish your first lesson to start building memories.'),
      h('p', { class: 'small muted' }, `${total} items tracked · ${boxes.slice(4).reduce((a, b) => a + b, 0)} in long-term memory (8+ day interval)`),
    ),
  );
}

function reviewCard(icon: string, t: string, sub: string, btn: string, enabled: boolean, fn: () => void) {
  return h('div', { class: 'card review-card' }, h('div', { class: 'rc-big' }, icon), h('h3', null, t), h('p', { class: 'muted small' }, sub), h('button', { class: 'btn primary', disabled: !enabled, onclick: fn }, btn));
}

export function reviewExercises(kind: string) {
  if (kind === 'weak') return buildReview(weakIds(14), 14);
  if (kind === 'mixed') return buildReview(shuffle(Object.keys(state.items)), 15);
  return buildReview(dueIds(), 16);
}

// ============================================================ GLOSSARY

let practiceIds: string[] = [];

export function termPracticeExercises() {
  return buildTermPractice(practiceIds.map((id) => itemById.get(id)).flatMap((r) => (r?.type === 'term' ? [r.term] : [])));
}

export function renderGlossary(root: HTMLElement) {
  let unitFilter = 0, query = '';
  const selected = new Set<string>();
  const list = h('div', { class: 'word-list' });
  const practiceBtn = h('button', { class: 'btn primary', onclick: practise }, 'Practise selected');

  function filtered(): Term[] {
    const q = query.trim().toLowerCase();
    return ALL_TERMS.filter((t) => (!unitFilter || termUnit(t.id).n === unitFilter) && (!q || [t.term, ...t.alts, t.def].some((x) => x.toLowerCase().includes(q))));
  }
  function draw() {
    const ts = filtered();
    list.replaceChildren(
      ...ts.map((t) => {
        const s = strength(t.id);
        const cb = h('input', { type: 'checkbox', checked: selected.has(t.id) });
        cb.addEventListener('change', () => {
          if (cb.checked) selected.add(t.id);
          else selected.delete(t.id);
          practiceBtn.textContent = selected.size ? `Practise selected (${selected.size})` : 'Practise selected';
        });
        return h('label', { class: 'word-row' }, cb, h('span', { class: 'w-emoji' }, t.icon), h('span', { class: 'w-pl' }, t.term), h('span', { class: 'w-def muted' }, rich(t.def)),
          h('span', { class: 'strength', title: item(t.id) ? `Memory strength ${Math.round(s * 100)}%` : 'Not learned yet' }, h('span', { style: { width: `${s * 100}%`, background: s > 0.6 ? 'var(--green)' : s > 0.3 ? 'var(--yellow)' : 'var(--red)' } })));
      }),
    );
    if (!ts.length) list.append(h('p', { class: 'muted' }, 'No term matches that search.'));
  }
  function practise() {
    if (selected.size < 2) return toast('Select at least 2 terms');
    practiceIds = [...selected];
    go('#practice');
  }
  const search = h('input', { class: 'search', placeholder: '🔎 Search terms and definitions…', 'aria-label': 'Search the glossary' });
  search.addEventListener('input', () => {
    query = search.value;
    draw();
  });
  const sel = h('select', { class: 'select', 'aria-label': 'Filter by unit' }, h('option', { value: '0' }, 'All units'), UNITS.map((u) => h('option', { value: String(u.n) }, `Unit ${u.n}: ${u.title}`)));
  sel.addEventListener('change', () => {
    unitFilter = Number(sel.value);
    draw();
  });
  root.replaceChildren(
    h('div', { class: 'page' }, h('h1', null, '📚 Glossary'),
      h('p', { class: 'muted' }, `All ${ALL_TERMS.length} terms on the path. Select some to build your own practice set, or flip through flashcards.`),
      h('div', { class: 'row wrap' }, search, sel, h('button', { class: 'btn secondary', onclick: () => flashcards(filtered()) }, '🃏 Flashcards'), practiceBtn), list),
  );
  draw();
}

function flashcards(terms: Term[]) {
  if (!terms.length) return toast('No terms to show');
  const deck = shuffle(terms);
  let i = 0, known = 0, flipped = false, defFirst = true;
  const overlay = h('div', { class: 'overlay' });
  function close() {
    overlay.remove();
    save();
    document.removeEventListener('keydown', key);
  }
  function key(e: KeyboardEvent) {
    if (e.key === 'Escape') close();
    else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (i < deck.length) flip();
    } else if (e.key === 'ArrowRight' || e.key === '2') rate(true);
    else if (e.key === 'ArrowLeft' || e.key === '1') rate(false);
  }
  function flip() {
    if (flipped) return;
    flipped = true;
    draw();
  }
  function rate(ok: boolean) {
    if (!flipped) return;
    review(deck[i].id, ok);
    if (ok) known++;
    i++;
    flipped = false;
    draw();
  }
  function draw() {
    if (i >= deck.length) {
      overlay.replaceChildren(h('div', { class: 'flash-wrap' }, h('h2', null, `Done! ${known}/${deck.length} known`), h('p', { class: 'muted' }, 'Your answers updated the review schedule.'), h('button', { class: 'btn primary', onclick: close }, 'Close')));
      return;
    }
    const t = deck[i];
    const face = flipped
      ? [h('div', { class: 'flash-emoji' }, t.icon), h('div', { class: 'flash-text' }, t.term), h('p', null, rich(t.def)), t.note ? h('p', { class: 'small muted' }, rich(t.note)) : null]
      : [defFirst ? h('p', { style: { fontSize: '1.2rem' } }, rich(t.def)) : h('div', { class: 'flash-text' }, t.term), h('div', { class: 'small muted' }, 'Answer in your head, then tap to flip')];
    overlay.replaceChildren(
      h('div', { class: 'flash-wrap' },
        h('div', { class: 'row spread' }, h('span', { class: 'muted' }, `${i + 1} / ${deck.length}`),
          h('button', { class: 'btn ghost small', onclick: () => { defFirst = !defFirst; draw(); } }, defFirst ? 'Meaning → term' : 'Term → meaning'),
          h('button', { class: 'icon-btn', title: 'Close', onclick: close }, '✕')),
        h('div', { class: 'flash' + (flipped ? ' flipped' : ''), onclick: flip }, h('div', { class: 'flash-face' }, face)),
        h('div', { class: 'row center', style: { visibility: flipped ? 'visible' : 'hidden' } },
          h('button', { class: 'btn danger', onclick: () => rate(false) }, '✖ Didn’t know (1)'),
          h('button', { class: 'btn primary', onclick: () => rate(true) }, '✔ Knew it (2)'))),
    );
  }
  document.addEventListener('keydown', key);
  document.body.append(overlay);
  draw();
}

// ============================================================ GUIDEBOOK

export function renderGuide(root: HTMLElement, n?: number) {
  if (!n) {
    root.replaceChildren(
      h(
        'div',
        { class: 'page' },
        h('h1', null, '📘 Guidebook'),
        h('p', { class: 'muted' }, 'Key ideas, terms and commands for every unit: your quick reference when you revise.'),
        h('div', { class: 'guide-grid' }, UNITS.map((u) => h('a', { class: 'guide-card', href: `#guide-${u.n}`, style: { borderColor: u.color } }, h('div', { class: 'gc-icon' }, u.icon), h('b', null, `${u.n}. ${u.title}`), h('div', { class: 'small muted' }, u.sub)))),
      ),
    );
    return;
  }
  const u = UNITS.find((x) => x.n === n);
  if (!u) return go('#guide');
  root.replaceChildren(
    h(
      'div',
      { class: 'page guide' },
      h('a', { class: 'back', href: '#guide' }, '← All units'),
      h('div', { class: 'unit-banner', style: { background: u.color } }, h('div', null, h('div', { class: 'unit-label' }, `UNIT ${u.n}`), h('h2', null, u.title), h('div', { class: 'unit-en' }, u.sub))),
      h('h2', null, '✅ By the end of this unit you can…'),
      h('ul', { class: 'can-do' }, u.can.map((c) => h('li', null, c))),
      ...u.lessons.map((l) =>
        h(
          'section',
          { class: 'card guide-lesson' },
          h('h2', null, `${l.icon} ${l.title}`),
          h('p', { class: 'muted' }, l.goal),
          ...l.tips.map((t) => h('div', { class: 'guide-tip' }, h('h3', null, '💡 ' + t.title), h('div', { html: t.html }))),
          h('table', { class: 'vocab' }, h('tbody', null, l.terms.map((t) => h('tr', null, h('td', null, t.icon), h('td', null, h('b', null, t.term)), h('td', { class: 'muted' }, rich(t.def), t.note ? [' ', h('i', null, rich(t.note))] : null))))),
          l.cmds.length ? h('table', { class: 'vocab' }, h('tbody', null, l.cmds.map((c) => h('tr', null, h('td', null, h('code', null, c.accept[0])), h('td', { class: 'muted' }, rich(c.why || c.prompt)))))) : null,
          lessonUnlocked(u, l) ? h('a', { class: 'btn secondary small', href: `#lesson-${l.id}` }, ls(l.id).level ? 'Practise this lesson' : 'Start this lesson') : null,
        ),
      ),
    ),
  );
}

// ============================================================ TOOLS INDEX

export function renderTools(root: HTMLElement) {
  root.replaceChildren(
    h(
      'div',
      { class: 'page' },
      h('h1', null, '🧰 Practice gym'),
      h('p', { class: 'muted' }, 'Labs and unlimited drills for the skills that need hands-on repetition. Everything runs in your browser; nothing is sent anywhere.'),
      h(
        'div',
        { class: 'guide-grid' },
        (Object.keys(TOOL_INFO) as ToolId[]).map((t) =>
          h('a', { class: 'guide-card', href: `#tool-${t}` }, h('div', { class: 'gc-icon' }, TOOL_INFO[t].icon), h('b', null, TOOL_INFO[t].name), h('div', { class: 'small muted' }, TOOL_INFO[t].desc)),
        ),
      ),
    ),
  );
}

// ============================================================ STATS

export function renderStats(root: HTMLElement) {
  const days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(Date.now() - (13 - i) * 86_400_000);
    return { d, xp: state.daily[dayKey(d)] ?? 0 };
  });
  const maxXp = Math.max(state.settings.dailyGoal, ...days.map((d) => d.xp));
  const items = Object.values(state.items);
  const learnedWords = Object.entries(state.items).filter(([id, s]) => id.startsWith('t:') && s.right > 0).length;
  const longTerm = items.filter((s) => s.box >= 4).length;
  const acc = state.answers.total ? Math.round((state.answers.correct / state.answers.total) * 100) : 0;
  const mins = Math.round(state.seconds / 60);
  root.replaceChildren(
    h(
      'div',
      { class: 'page' },
      h('h1', null, '📈 Your progress'),
      h(
        'div',
        { class: 'stat-grid' },
        statCard('🔥', String(liveStreak()), 'day streak'),
        statCard('🏅', String(state.bestStreak), 'best streak'),
        statCard('⚡', String(state.xp), 'total XP'),
        statCard('📚', `${learnedWords}/${ALL_TERMS.length}`, 'terms learned'),
        statCard('🧠', String(longTerm), 'in long-term memory'),
        statCard('🎯', `${acc}%`, 'accuracy'),
        statCard('⏱️', `${mins} min`, 'time studied'),
        statCard('🏆', `${UNITS.filter(unitPassed).length}/${UNITS.length}`, 'units passed'),
      ),
      h('h2', null, 'XP — last 14 days'),
      h(
        'div',
        { class: 'xp-chart' },
        days.map(({ d, xp }) =>
          h(
            'div',
            { class: 'xp-col', title: `${xp} XP` },
            h('div', { class: 'xp-val small' }, xp ? String(xp) : ''),
            h('div', { class: 'xp-bar-wrap' }, h('div', { class: 'xp-bar' + (xp >= state.settings.dailyGoal ? ' met' : ''), style: { height: `${(xp / maxXp) * 100}%` } })),
            h('div', { class: 'xp-day small muted' }, ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'][d.getDay()]),
          ),
        ),
      ),
      h('h2', null, 'Units'),
      h(
        'div',
        { class: 'unit-progress-list' },
        UNITS.map((u) =>
          h('div', { class: 'upl' }, h('span', null, `${u.icon} ${u.n}. ${u.title}`), h('div', { class: 'upl-bar' }, h('div', { style: { width: `${unitProgress(u) * 100}%`, background: u.color } })), h('span', { class: 'small muted' }, state.units[u.n]?.passed ? `✅ ${Math.round(state.units[u.n].score * 100)}%` : '')),
        ),
      ),
    ),
  );
}

function statCard(icon: string, v: string, l: string) {
  return h('div', { class: 'card stat-card' }, h('div', { class: 'sc-icon' }, icon), h('div', { class: 'sc-val' }, v), h('div', { class: 'sc-label muted small' }, l));
}

// ============================================================ METHOD

export function renderScience(root: HTMLElement) {
  const items: [string, string, string][] = [
    ['🔁', 'Spaced repetition', 'Every term, question and command gets its own review schedule (1, 2, 4, 8, 16, 35, 70 days). A miss brings it back soon.'],
    ['🧪', 'Retrieval practice', 'Almost every screen asks you to recall something. Pulling an answer out of memory strengthens it more than re-reading it.'],
    ['📈', 'Recognise → recall → apply', 'Learn is mostly recognition. Practice adds typing terms and commands. Mastery is nearly all typing.'],
    ['🔀', 'Interleaving', 'Reviews mix every unit, so you also practise telling similar ideas apart, such as hashing, encoding and encryption.'],
    ['🕵️', 'Scenarios and case files', 'Each unit ends with a fictional incident, because knowing a definition is different from recognising it in the wild.'],
    ['🎯', 'Mastery checkpoints', 'You need 80% on a mixed test before the next unit opens. Studied it already? Settings can unlock everything.'],
  ];
  root.replaceChildren(
    h('div', { class: 'page' }, h('h1', null, '🔬 How this course works'),
      h('div', { class: 'science' }, items.map(([i, t, d]) => h('div', { class: 'card sci' }, h('div', { class: 'sci-icon' }, i), h('div', null, h('h3', null, t), h('p', null, d))))),
      h('div', { class: 'card info' }, h('h3', null, '⚖️ Use it legally'), h('p', null, 'The offensive topics are here so you can test and defend systems. Only scan, attack or social-engineer systems and people you have written permission to test. Use your own lab or legal platforms such as OverTheWire, Root-Me, TryHackMe and Hack The Box.'))),
  );
}

// ============================================================ SETTINGS

export function renderSettings(root: HTMLElement) {
  const s = state.settings;
  const toggle = (label: string, key: 'sound' | 'unlockAll', desc: string) => {
    const cb = h('input', { type: 'checkbox', checked: s[key] });
    cb.addEventListener('change', () => {
      s[key] = cb.checked;
      save();
    });
    return h('label', { class: 'setting' }, h('div', null, h('b', null, label), h('div', { class: 'small muted' }, desc)), cb);
  };
  const goal = h('select', { class: 'select' }, [10, 20, 30, 50, 80].map((g) => h('option', { value: String(g), selected: s.dailyGoal === g }, `${g} XP / day — ${{ 10: 'casual', 20: 'regular', 30: 'serious', 50: 'intense', 80: 'insane' }[g]}`)));
  goal.addEventListener('change', () => {
    s.dailyGoal = Number(goal.value);
    save();
  });
  const box = h('textarea', { class: 'answer-input small', rows: 4, style: { display: 'none', marginTop: '10px' } });
  const file = h('input', { type: 'file', accept: '.json', style: { display: 'none' } });
  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    if (!f) return;
    try {
      importJson(await f.text());
    } catch (e) {
      toast('Import failed: ' + (e as Error).message);
    }
  });
  root.replaceChildren(
    h(
      'div',
      { class: 'page' },
      h('h1', null, '⚙️ Settings'),
      h('div', { class: 'card' }, h('h3', null, '🎯 Goals'), h('label', { class: 'setting' }, h('div', null, h('b', null, 'Daily goal')), goal), toggle('Unlock everything', 'unlockAll', 'Skip the order — useful if you already studied some units in class.'), toggle('Sound effects', 'sound', 'Dings and pops for right and wrong answers.')),
      h(
        'div',
        { class: 'card' },
        h('h3', null, '💾 Your data'),
        h('p', { class: 'small muted' }, 'Progress is saved on this device only. To move it between your phone and computer, tap Copy progress, send the text to yourself, then Paste progress on the other device.'),
        h(
          'div',
          { class: 'row wrap' },
          h('button', {
            class: 'btn secondary small',
            onclick: async () => {
              box.value = exportJson();
              box.style.display = 'block';
              try {
                await navigator.clipboard.writeText(box.value);
                toast('Progress copied — paste it on your other device');
              } catch {
                box.select();
                toast('Copy the text in the box below');
              }
            },
          }, '📋 Copy progress'),
          h('button', {
            class: 'btn secondary small',
            onclick: () => {
              if (box.style.display !== 'block' || !box.value.trim()) {
                box.value = '';
                box.style.display = 'block';
                box.placeholder = 'Paste copied progress here, then tap “Paste progress” again';
                box.focus();
                return;
              }
              try {
                importJson(box.value.trim());
              } catch (e) {
                toast('Import failed: ' + (e as Error).message);
              }
            },
          }, '📥 Paste progress'),
          h('button', { class: 'btn ghost small', onclick: () => file.click() }, '📂 Import file'),
          h('button', { class: 'btn danger small', onclick: async () => (await ask('Delete ALL progress? This cannot be undone.', 'Delete everything')) && resetAll() }, '🗑 Reset everything'),
          file,
        ),
        box,
      ),
    ),
  );
}
