import './style.css';
import type { ToolId } from './types';
import { UNITS, lessonById, unitById } from './data/course';
import { buildCheckpoint, buildLesson, buildStory } from './engine/generate';
import { addXp, dueIds, liveStreak, onChange, save, state, todayXp } from './engine/store';
import { h } from './ui/dom';
import { renderGuide, renderPath, renderReviewHub, renderScience, renderSettings, renderStats, renderTools, renderGlossary, reviewExercises, termPracticeExercises } from './ui/pages';
import { runSession } from './ui/player';
import { ls } from './ui/progress';
import { TOOL_INFO, renderTool } from './ui/tools';

const app = document.getElementById('app')!;

// ---------- shell ----------

const NAV: [string, string, string][] = [
  ['#learn', '🗺️', 'Learn'],
  ['#review', '🧠', 'Review'],
  ['#words', '📚', 'Glossary'],
  ['#guide', '📘', 'Guide'],
  ['#tools', '🧰', 'Labs'],
  ['#stats', '📈', 'Progress'],
  ['#science', '🔬', 'Method'],
  ['#prefs', '⚙️', 'Settings'],
];

const topStats = h('div', { class: 'top-stats' });
const navEl = h('nav', { class: 'nav' });
const main = h('main', { class: 'main' });
const shell = h(
  'div',
  { class: 'shell' },
  h('aside', { class: 'sidebar' }, h('a', { class: 'logo', href: '#learn' }, h('span', { class: 'logo-icon' }, '🦊'), h('span', null, 'Cyber', h('b', null, 'Path'))), navEl),
  h('div', { class: 'content' }, h('header', { class: 'topbar' }, h('a', { class: 'logo mobile-only', href: '#learn' }, '🦊'), topStats, h('a', { class: 'phone-gear', href: '#prefs', title: 'Settings', 'aria-label': 'Settings' }, '⚙️')), main),
);

function drawTop() {
  const due = dueIds().length;
  const goal = state.settings.dailyGoal;
  const tx = todayXp();
  const pct = Math.min(1, tx / goal);
  const streak = liveStreak();
  const ring = `conic-gradient(var(--yellow) ${pct * 360}deg, var(--line) 0)`;
  topStats.replaceChildren(
    h('span', { class: 'ts' + (streak ? ' fire' : ''), title: 'Day streak' }, '🔥 ', String(streak)),
    h('span', { class: 'ts xp', title: 'Total XP' }, '⚡ ', String(state.xp)),
    h('span', { class: 'ts goal-ring', title: `Daily goal ${tx}/${goal} XP`, style: { background: ring } }, h('span', null, pct >= 1 ? '✓' : '🎯')),
    h('a', { class: 'ts review-badge' + (due ? ' has' : ''), href: '#review', title: 'Items due for review' }, '🧠 ', String(due)),
  );
  const cur = location.hash || '#learn';
  navEl.replaceChildren(
    ...NAV.map(([href, icon, label]) =>
      h('a', { class: 'nav-item' + ((href === '#learn' ? cur === '#learn' || cur === '' : cur.startsWith(href)) ? ' active' : ''), href }, h('span', { class: 'nav-icon' }, icon), h('span', { class: 'nav-label' }, label)),
    ),
  );
}
onChange(drawTop);

// ---------- sessions ----------

function fullscreen() {
  app.replaceChildren(h('div', { class: 'session-root' }));
  return app.firstElementChild as HTMLElement;
}

function withShell() {
  if (app.firstElementChild !== shell) app.replaceChildren(shell);
  drawTop();
  main.scrollTop = 0;
  window.scrollTo(0, 0);
  return main;
}

function startLesson(id: string) {
  const ref = lessonById.get(id);
  if (!ref) return (location.hash = '#learn');
  const { unit, lesson } = ref;
  const before = ls(id);
  const level = Math.min(before.level, 2);
  runSession(fullscreen(), {
    title: lesson.title,
    color: unit.color,
    exercises: buildLesson(unit, lesson, level),
    finish: (st) => {
      const newLevel = Math.min(3, before.level + 1);
      state.lessons[id] = { level: newLevel, best: Math.max(before.best, st.accuracy) };
      const xp = 10 + level * 3 + (st.accuracy === 1 ? 5 : 0);
      addXp(xp);
      const names = ['', 'Learned', 'Practised', 'Mastered'];
      return {
        xp,
        heading: st.accuracy === 1 ? `Perfect lesson!` : st.accuracy > 0.8 ? `Great job!` : `Lesson complete!`,
        message: `“${lesson.title}” — ${names[newLevel]} ${'👑'.repeat(newLevel)}${newLevel < 3 ? ' · Do it again later to level up.' : ''}`,
      };
    },
    done: () => (location.hash = '#learn'),
    exit: () => (location.hash = '#learn'),
  });
}

function startStory(n: number) {
  const u = unitById(n);
  if (!u) return (location.hash = '#learn');
  runSession(fullscreen(), {
    title: u.story.title,
    color: u.color,
    exercises: buildStory(u),
    finish: (st) => {
      state.stories[n] = true;
      const xp = 10 + Math.round(st.accuracy * 5);
      addXp(xp);
      return { xp, heading: `Case closed!`, message: `You judged ${st.firstTryRight}/${st.graded} statements correctly about “${u.story.title}”.` };
    },
    done: () => (location.hash = '#learn'),
    exit: () => (location.hash = '#learn'),
  });
}

function startCheckpoint(n: number) {
  const u = unitById(n);
  if (!u) return (location.hash = '#learn');
  runSession(fullscreen(), {
    title: `Unit ${n} checkpoint`,
    color: u.color,
    exercises: buildCheckpoint(u),
    finish: (st) => {
      const passed = st.accuracy >= 0.8;
      const prev = state.units[n];
      state.units[n] = { passed: passed || !!prev?.passed, score: Math.max(prev?.score ?? 0, st.accuracy) };
      const xp = passed ? 25 : 8;
      addXp(xp);
      save();
      return passed
        ? { xp, passed, heading: `Unit ${n} cleared! 🏆`, message: n < UNITS.length ? `You scored ${Math.round(st.accuracy * 100)}%. Unit ${n + 1} is now unlocked.` : `You have completed the whole path. Congratulations!` }
        : { xp, passed, heading: `Not yet!`, message: `You scored ${Math.round(st.accuracy * 100)}% (80% needed). Revise the lessons you found hard (look for the 🧠 review), then try again — every attempt strengthens your memory.` };
    },
    done: () => (location.hash = '#learn'),
    exit: () => (location.hash = '#learn'),
  });
}

function startReview(kind: string) {
  const exercises = kind === 'words' ? termPracticeExercises() : reviewExercises(kind);
  if (!exercises.length) return (location.hash = '#review');
  runSession(fullscreen(), {
    title: 'Review',
    exercises,
    finish: (st) => {
      const xp = Math.max(3, st.firstTryRight);
      addXp(xp);
      return { xp, heading: `Review done!`, message: `${st.firstTryRight}/${st.graded} correct on the first try. Your review schedule has been updated.` };
    },
    done: () => (location.hash = kind === 'words' ? '#words' : '#review'),
    exit: () => (location.hash = kind === 'words' ? '#words' : '#review'),
  });
}

// ---------- router ----------

function route() {
  // Routes are plain hash names (#lesson-1-1a, #guide-9).
  const raw = location.hash.slice(1);
  const dash = raw.indexOf('-');
  const p = dash < 0 ? raw : raw.slice(0, dash);
  const a = dash < 0 ? '' : raw.slice(dash + 1);
  switch (p) {
    case '':
    case 'learn':
      return renderPath(withShell());
    case 'lesson':
      return startLesson(a);
    case 'story':
      return startStory(Number(a));
    case 'checkpoint':
      return startCheckpoint(Number(a));
    case 'review':
      return a ? startReview(a) : renderReviewHub(withShell());
    case 'practice':
      return startReview('words');
    case 'words':
      return renderGlossary(withShell());
    case 'guide':
      return renderGuide(withShell(), a ? Number(a) : undefined);
    case 'tools':
      return renderTools(withShell());
    case 'tool':
      return a in TOOL_INFO ? renderTool(withShell(), a as ToolId) : renderTools(withShell());
    case 'stats':
      return renderStats(withShell());
    case 'science':
      return renderScience(withShell());
    case 'prefs':
      return renderSettings(withShell());
    default:
      location.hash = '#learn';
  }
}

window.addEventListener('hashchange', route);
route();

let welcomed = false;
try {
  welcomed = !!localStorage.getItem('cyber-path-welcomed');
  localStorage.setItem('cyber-path-welcomed', '1');
} catch {
  /* storage unavailable */
}
if (!welcomed) {
  const ov = h('div', { class: 'overlay' },
    h('div', { class: 'flash-wrap welcome' }, h('div', { class: 'end-mascot bounce' }, '🦊'), h('h1', null, 'Welcome to CyberPath'),
      h('p', null, `A full cybersecurity course in ${UNITS.length} units of short, hands-on lessons.`),
      h('ul', { class: 'welcome-list' },
        h('li', null, '🗺️ Follow the path: lessons → case file → checkpoint'),
        h('li', null, '👑 Replay lessons to level up: Learn → Practice → Mastery'),
        h('li', null, '🧰 Try the labs: subnets, ciphers, hashes, firewalls, phishing'),
        h('li', null, '🧠 Come back daily to clear your reviews')),
      h('button', { class: 'btn primary wide', onclick: () => ov.remove() }, 'Start')));
  document.body.append(ov);
}

// Installable app: offline cache (production build only).
if (import.meta.env.PROD && 'serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* offline mode unavailable */
    });
  });
}
