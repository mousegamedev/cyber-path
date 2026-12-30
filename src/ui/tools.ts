import type { ToolId } from '../types';
import { sfx } from '../engine/audio';
import { caesar, fromBase64, gcd, isPrime, modinv, modpow, sha, toBase64, unxorHex, vigenere, xorHex } from '../engine/classic';
import { subnet, validIp } from '../engine/net';
import { addXp } from '../engine/store';
import { rand, randInt, sample, shuffle } from '../engine/text';
import { INTERVIEW } from '../data/interview';
import { h } from './dom';
import { rich } from './exercises';

export const TOOL_INFO: Record<ToolId, { icon: string; name: string; desc: string }> = {
  subnet: { icon: '🧮', name: 'Subnet trainer', desc: 'Network, broadcast, mask and host counts, plus a calculator' },
  ports: { icon: '🔌', name: 'Port drill', desc: 'Match services with their default ports' },
  binary: { icon: '💾', name: 'Binary and hex', desc: 'Convert between decimal, binary and hexadecimal' },
  chmod: { icon: '🐧', name: 'chmod trainer', desc: 'Read and write Linux permissions' },
  firewall: { icon: '🧱', name: 'Firewall simulator', desc: 'Which rule decides the packet’s fate?' },
  cipher: { icon: '🔤', name: 'Cipher lab', desc: 'Caesar, Vigenère, XOR, Base64, and a code to crack' },
  hash: { icon: '🧬', name: 'Hash lab', desc: 'Avalanche effect and a proof-of-work miner' },
  pubkey: { icon: '🗝️', name: 'RSA and Diffie-Hellman', desc: 'Step through both with small numbers' },
  phish: { icon: '🎣', name: 'Phishing spotter', desc: 'Decide whether each message is safe' },
  interview: { icon: '🎤', name: 'Interview prep', desc: 'Common security interview questions with model answers' },
};

export function renderTool(root: HTMLElement, id: ToolId) {
  const t = TOOL_INFO[id];
  const body = h('div');
  root.replaceChildren(h('div', { class: 'page' }, h('a', { class: 'back', href: '#tools' }, '← All labs'), h('h1', null, `${t.icon} ${t.name}`), body));
  ({ subnet: subnetLab, ports, binary, chmod, firewall, cipher, hash: hashLab, pubkey, phish, interview })[id](body);
}

// ---------- shared drill ----------

interface Question { prompt: (Node | string)[]; answer: string; options?: string[]; hint?: string; explain?: string; same?: (v: string) => boolean }

/** Endless quiz: multiple choice when options are given, typed otherwise. */
function drill(next: () => Question) {
  let right = 0, total = 0;
  const score = h('div', { class: 'tool-score' });
  const box = h('div', { class: 'card quiz' });
  function show() {
    const q = next();
    let done = false;
    const fb = h('div', { class: 'tool-fb', role: 'status' });
    const nextBtn = h('button', { class: 'btn primary', style: { display: 'none', marginTop: '12px' }, onclick: () => show() }, 'Next');
    const finish = (ok: boolean) => {
      done = true;
      total++;
      if (ok) right++;
      sfx(ok ? 'right' : 'wrong');
      if (ok) addXp(1);
      score.textContent = `Score: ${right}/${total}`;
      fb.className = 'tool-fb ' + (ok ? 'ok' : 'bad');
      fb.replaceChildren(ok ? '✔ Correct! ' : `✖ Answer: ${q.answer}. `, ...(q.explain ? rich(q.explain) : []));
      nextBtn.style.display = '';
      nextBtn.focus();
    };
    let input: HTMLElement;
    let focus: HTMLElement | undefined;
    if (q.options) {
      const btns = q.options.map((o) => h('button', { class: 'choice', onclick: (e: Event) => {
        if (done) return;
        btns.forEach((b, i) => {
          b.disabled = true;
          if (q.options![i] === q.answer) b.classList.add('right');
        });
        if (o !== q.answer) (e.currentTarget as HTMLElement).classList.add('wrong');
        finish(o === q.answer);
      } }, h('span', null, rich(o))));
      input = h('div', { class: 'choices' }, btns);
    } else {
      const inp = h('input', { class: 'answer-input mono', placeholder: q.hint ?? 'Answer', 'aria-label': 'Your answer', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
      const check = () => {
        const v = inp.value.trim();
        if (done || !v) return;
        inp.readOnly = true;
        go.style.display = 'none';
        finish(q.same ? q.same(v) : v.toLowerCase() === q.answer.toLowerCase());
      };
      inp.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' || done) return;
        e.preventDefault();
        check();
      });
      const go = h('button', { class: 'btn', onclick: check }, 'Check');
      input = h('div', null, inp, go);
      focus = inp;
    }
    box.replaceChildren(h('div', { class: 'quiz-q' }, q.prompt), input, fb, nextBtn);
    focus?.focus();
  }
  show();
  return h('div', null, score, box);
}

function tabs(entries: [string, () => HTMLElement][]) {
  const body = h('div');
  const btns = entries.map(([name, make], i) => h('button', { class: 'tab', onclick: () => open(i, make) }, name));
  function open(i: number, make: () => HTMLElement) {
    btns.forEach((b, j) => b.classList.toggle('active', i === j));
    body.replaceChildren(make());
  }
  open(0, entries[0][1]);
  return h('div', null, h('div', { class: 'tabs' }, btns), body);
}

function field(label: string, value: string, onInput: () => void, extra: Record<string, string> = {}) {
  const input = h('input', { class: 'answer-input mono', autocomplete: 'off', spellcheck: 'false', ...extra });
  input.value = value;
  input.addEventListener('input', onInput);
  return { input, el: h('label', { class: 'field' }, label, input) };
}

// ---------- networking ----------

function subnetLab(root: HTMLElement) {
  const quiz = () => drill(() => {
    const ip = `${rand([10, 172, 192, 140, 201])}.${randInt(0, 255)}.${randInt(0, 255)}.${randInt(1, 254)}`;
    const p = rand([8, 16, 20, 22, 23, 24, 25, 26, 27, 28, 29, 30]);
    const s = subnet(ip, p);
    const [label, answer] = rand<[string, string]>([
      ['network address', s.network], ['broadcast address', s.broadcast], ['subnet mask', s.mask], ['number of usable hosts', String(s.hosts)],
    ]);
    return { prompt: ['Host ', h('code', null, `${ip}/${p}`), h('br'), 'What is the ', h('b', null, label), '?'], answer, hint: label.startsWith('number') ? 'e.g. 254' : 'e.g. 192.168.1.0', explain: `/${p} leaves ${32 - p} host bits: 2^${32 - p} − 2 = ${s.hosts} usable hosts, mask ${s.mask}.` };
  });
  const calc = () => {
    const out = h('div', { class: 'lab-out', role: 'status' });
    const draw = () => {
      const [ip, p] = f.input.value.trim().split('/');
      const prefix = Number(p);
      if (!validIp(ip) || !p || !Number.isInteger(prefix) || prefix < 1 || prefix > 30) return void (out.textContent = 'Enter an address such as 192.168.10.77/26 (prefix 1 to 30)');
      const s = subnet(ip, prefix);
      out.textContent = `Mask       ${s.mask}\nNetwork    ${s.network}/${prefix}\nFirst host ${s.first}\nLast host  ${s.last}\nBroadcast  ${s.broadcast}\nHosts      ${s.hosts}`;
    };
    const f = field('Address / prefix', '140.25.0.77/25', draw);
    draw();
    return h('div', { class: 'card' }, f.el, out);
  };
  root.append(tabs([['Drill', quiz], ['Calculator', calc]]));
}

const PORTS: [string, string][] = [
  ['FTP control', '21/tcp'], ['SSH', '22/tcp'], ['Telnet', '23/tcp'], ['SMTP (server to server)', '25/tcp'], ['DNS', '53/udp'], ['DHCP server', '67/udp'], ['DHCP client', '68/udp'],
  ['HTTP', '80/tcp'], ['Kerberos', '88/tcp'], ['POP3', '110/tcp'], ['NetBIOS session', '139/tcp'], ['IMAP', '143/tcp'], ['BGP', '179/tcp'], ['LDAP', '389/tcp'], ['HTTPS', '443/tcp'], ['SMB', '445/tcp'],
  ['SMTPS (implicit TLS)', '465/tcp'], ['Mail submission (STARTTLS)', '587/tcp'], ['LDAPS', '636/tcp'], ['IMAPS', '993/tcp'], ['POP3S', '995/tcp'], ['TACACS+', '49/tcp'], ['RADIUS authentication', '1812/udp'],
  ['MySQL', '3306/tcp'], ['RDP', '3389/tcp'], ['PostgreSQL', '5432/tcp'], ['RIP', '520/udp'],
];

function ports(root: HTMLElement) {
  root.append(drill(() => {
    const [svc, port] = rand(PORTS);
    const others = (i: 0 | 1, not: string) => sample([...new Set(PORTS.map((p) => p[i]))].filter((x) => x !== not), 3);
    return Math.random() < 0.5
      ? { prompt: ['Default port for ', h('b', null, svc), '?'], answer: port, options: shuffle([port, ...others(1, port)]) }
      : { prompt: ['What usually listens on ', h('code', null, port), '?'], answer: svc, options: shuffle([svc, ...others(0, svc)]) };
  }));
}

function binary(root: HTMLElement) {
  root.append(drill(() => {
    const n = randInt(1, 255), bin = n.toString(2).padStart(8, '0'), hex = n.toString(16).padStart(2, '0').toUpperCase();
    const forms: [string, string, number][] = [['decimal', String(n), 10], ['binary', bin, 2], ['hexadecimal', hex, 16]];
    const [from, to] = shuffle(forms);
    const digits = to[2] === 2 ? /^(0b)?[01]+$/i : to[2] === 10 ? /^\d+$/ : /^(0x)?[0-9a-f]+$/i;
    return { prompt: ['Convert ', from[0], ' ', h('code', null, from[1]), ' to ', h('b', null, to[0])], answer: to[1], same: (v) => digits.test(v) && parseInt(v.replace(/^0[bx]/i, ''), to[2]) === n, explain: `${n} = ${bin} = 0x${hex}. Each hex digit is 4 bits.` };
  }));
}

// ---------- Linux ----------

const rwx = (mode: string) => [...mode].map((d) => ['r', 'w', 'x'].map((c, i) => (Number(d) & (4 >> i) ? c : '-')).join('')).join('');

function chmod(root: HTMLElement) {
  const quiz = () => drill(() => {
    const mode = rand(['755', '644', '600', '700', '640', '750', '664', '775', '444', '400', '711', '777', '660', '500']);
    return Math.random() < 0.5
      ? { prompt: ['Octal mode for ', h('code', null, rwx(mode)), '?'], answer: mode, hint: 'e.g. 754', explain: 'r = 4, w = 2, x = 1, added per group (owner, group, others).' }
      : { prompt: ['Symbolic form of ', h('code', null, mode), '?'], answer: rwx(mode), hint: 'e.g. rwxr-xr--', explain: 'r = 4, w = 2, x = 1, added per group (owner, group, others).' };
  });
  const build = () => {
    const out = h('div', { class: 'lab-out', role: 'status' });
    const boxes = [6, 4, 4].map((d, g) => [4, 2, 1].map((bit) => {
      const cb = h('input', { type: 'checkbox', checked: !!(d & bit), 'aria-label': `${['owner', 'group', 'others'][g]} ${{ 4: 'read', 2: 'write', 1: 'execute' }[bit]}` });
      cb.addEventListener('change', draw);
      return cb;
    }));
    function draw() {
      const mode = boxes.map((g) => g.reduce((n, cb, i) => n + (cb.checked ? 4 >> i : 0), 0)).join('');
      const warn = Number(mode[2]) & 2 ? '\n⚠ Anyone on the system can modify this file.' : '';
      out.textContent = `chmod ${mode} file\n-${rwx(mode)}${warn}`;
    }
    draw();
    return h('div', { class: 'card' }, h('div', { class: 'perm-grid' }, h('span'), ['Read', 'Write', 'Execute'].map((x) => h('b', null, x)), boxes.flatMap((g, i) => [h('b', null, ['Owner', 'Group', 'Others'][i]), ...g])), out);
  };
  root.append(tabs([['Drill', quiz], ['Builder', build]]));
}

// ---------- firewall ----------

interface Rule { act: string; proto: string; src: string; port: string }

function firewall(root: HTMLElement) {
  root.append(h('p', { class: 'muted' }, 'Rules are read from top to bottom. The first one that matches decides, and the chain’s default policy handles the rest.'));
  root.append(drill(() => {
    const nets = ['10.0.0.0/8', '192.168.1.0/24', '203.0.113.0/24'];
    const pool: Rule[] = [];
    for (const src of [...nets, 'any']) for (const port of ['22', '80', '443', '53']) pool.push({ act: rand(['ACCEPT', 'DROP']), proto: port === '53' ? 'udp' : 'tcp', src, port });
    for (const src of nets) pool.push({ act: rand(['ACCEPT', 'DROP']), proto: 'any', src, port: 'any' });
    const rules = sample(pool, 4);
    // One packet in four is random, so the default policy is sometimes the answer.
    const target = rand(Math.random() < 0.25 ? pool : rules);
    const src = target.src === 'any' ? rand(nets) : target.src;
    const pkt = { src: src.replace(/0\/.*$/, String(randInt(2, 200))), port: target.port === 'any' ? rand(['22', '80', '443']) : target.port, proto: target.proto === 'any' ? 'tcp' : target.proto };
    const inNet = (r: Rule) => r.src === 'any' || r.src === src;
    const hit = rules.findIndex((r) => inNet(r) && (r.proto === 'any' || r.proto === pkt.proto) && (r.port === 'any' || r.port === pkt.port));
    const name = (i: number) => `Rule ${i + 1} (${rules[i].act})`;
    const policy = 'Default policy (DROP)';
    return {
      prompt: [
        h('div', { class: 'gscroll' }, h('table', { class: 'gtable' }, h('tr', null, ['#', 'Action', 'Service', 'Source'].map((x) => h('th', null, x))),
          rules.map((r, i) => h('tr', null, [String(i + 1), r.act, r.port === 'any' ? 'any' : `${r.proto}/${r.port}`, r.src].map((x) => h('td', null, x)))), h('tr', null, h('td', null, '–'), h('td', { colSpan: 3 }, 'Default policy: DROP')))),
        'Incoming packet: ', h('code', null, `${pkt.proto} ${pkt.src} → port ${pkt.port}`), h('br'), 'What decides it?',
      ],
      answer: hit < 0 ? policy : name(hit), options: [...rules.map((_, i) => name(i)), policy],
      explain: 'First match wins, so rule order matters as much as rule content.',
    };
  }));
}

// ---------- crypto ----------

const SECRETS = ['the attacker was inside the network for two hundred days', 'never reuse the key of a one time pad', 'patch the server before the weekend starts', 'security through obscurity is not security', 'meet me at the data centre when the logs rotate', 'defence in depth means more than one layer'];

function freqChart(text: string) {
  const letters = text.toUpperCase().replace(/[^A-Z]/g, '');
  const counts = Array.from({ length: 26 }, (_, i) => [...letters].filter((c) => c.charCodeAt(0) === 65 + i).length);
  const max = Math.max(1, ...counts);
  return h('div', { class: 'freq', role: 'img', 'aria-label': 'Letter frequency chart' }, counts.map((n, i) => h('div', { title: `${String.fromCharCode(65 + i)}: ${n}` }, h('i', { style: { height: `${(n / max) * 75}%` } }), String.fromCharCode(65 + i))));
}

function cipher(root: HTMLElement) {
  const lab = () => {
    const algs: Record<string, { key: string; note: string; enc(s: string, k: string): string; dec(s: string, k: string): string }> = {
      Caesar: { key: '3', note: 'Shift each letter. Only 25 useful keys, so trying them all is instant.', enc: (s, k) => caesar(s, Number(k) || 0), dec: (s, k) => caesar(s, -(Number(k) || 0)) },
      Vigenère: { key: 'LEMON', note: 'A repeating keyword of shifts. Repeats in the ciphertext reveal the key length (Kasiski).', enc: (s, k) => vigenere(s, k, 1), dec: (s, k) => vigenere(s, k, -1) },
      XOR: { key: 'k3y', note: 'Output is hexadecimal. Perfectly secret only if the key is random, as long as the message and never reused.', enc: xorHex, dec: unxorHex },
      ROT13: { key: '', note: 'Caesar with a shift of 13, so applying it twice gives the original. Windows UserAssist registry values use it.', enc: (s) => caesar(s, 13), dec: (s) => caesar(s, 13) },
      Base64: { key: '', note: 'This is encoding, not encryption. There is no key, so anyone can reverse it.', enc: toBase64, dec: fromBase64 },
    };
    const sel = h('select', { class: 'select', 'aria-label': 'Cipher' }, Object.keys(algs).map((a) => h('option', { value: a }, a)));
    const dir = h('select', { class: 'select', 'aria-label': 'Direction' }, h('option', { value: 'enc' }, 'Encrypt / encode'), h('option', { value: 'dec' }, 'Decrypt / decode'));
    const out = h('div', { class: 'lab-out', role: 'status' }), note = h('p', { class: 'small muted' }), chart = h('div');
    const text = field('Text', 'Attack at dawn', draw), key = field('Key', '3', draw);
    function draw() {
      const a = algs[sel.value];
      note.textContent = a.note;
      key.el.style.display = a.key ? '' : 'none';
      try {
        out.textContent = a[dir.value as 'enc' | 'dec'](text.input.value, key.input.value);
      } catch {
        out.textContent = 'That input can’t be decoded with this method.';
      }
      chart.replaceChildren(freqChart(out.textContent));
    }
    sel.addEventListener('change', () => {
      key.input.value = algs[sel.value].key;
      draw();
    });
    dir.addEventListener('change', draw);
    draw();
    return h('div', { class: 'card' }, h('div', { class: 'row wrap' }, sel, dir), text.el, key.el, out, note, h('b', { class: 'small' }, 'Letter frequency of the output'), chart);
  };
  const crack = () => {
    const secret = rand(SECRETS), k = randInt(1, 25), ct = caesar(secret, k).toUpperCase();
    const out = h('div', { class: 'lab-out' }), fb = h('div', { class: 'tool-fb ok', role: 'status' });
    const slider = h('input', { type: 'range', min: '0', max: '25', style: { width: '100%' }, 'aria-label': 'Shift' });
    slider.value = '0';
    const val = h('b', null, '0');
    let won = false;
    const draw = () => {
      val.textContent = slider.value;
      out.textContent = caesar(ct, -Number(slider.value));
      if (Number(slider.value) === k && !won) {
        won = true;
        sfx('right');
        addXp(3);
      }
      fb.textContent = Number(slider.value) === k ? `🔓 Cracked! The shift was ${k}.` : '';
    };
    slider.addEventListener('input', draw);
    draw();
    const card = h('div', { class: 'card' }, h('p', null, 'Find the shift that turns this into English. Tip: the tallest bar is often E.'), h('div', { class: 'lab-out' }, ct), freqChart(ct), h('p', null, 'Shift: ', val), slider, out, fb,
      h('button', { class: 'btn secondary small', style: { marginTop: '12px' }, onclick: () => card.replaceWith(crack()) }, 'New message'));
    return card;
  };
  root.append(tabs([['Lab', lab], ['Crack a Caesar', crack]]));
}

function hashLab(root: HTMLElement) {
  if (!globalThis.crypto?.subtle) return root.append(h('p', null, 'This lab needs a secure page (https or localhost).'));
  const avalanche = () => {
    const alg = h('select', { class: 'select', 'aria-label': 'Algorithm' }, ['SHA-256', 'SHA-1', 'SHA-512'].map((a) => h('option', { value: a }, a)));
    const o1 = h('div', { class: 'lab-out' }), o2 = h('div', { class: 'lab-out' }), info = h('p', { class: 'small muted', role: 'status' });
    let run = 0;
    const draw = async () => {
      const id = ++run;
      const [x, y] = await Promise.all([sha(alg.value, a.input.value), sha(alg.value, b.input.value)]);
      if (id !== run) return;
      o1.textContent = x;
      o2.replaceChildren(...[...y].map((c, i) => (c === x[i] ? c : h('span', { class: 'diff' }, c))));
      const bits = [...x].reduce((n, c, i) => n + (parseInt(c, 16) ^ parseInt(y[i], 16)).toString(2).replace(/0/g, '').length, 0);
      info.textContent = `${bits} of ${x.length * 4} output bits differ (${Math.round((bits / (x.length * 4)) * 100)}%). A good hash changes about half its bits for any change of input.${alg.value === 'SHA-1' ? ' SHA-1 is broken for collisions: do not use it for signatures.' : ''}`;
    };
    const a = field('Message A', 'Pay Bob 100 euros', draw), b = field('Message B', 'Pay Bob 900 euros', draw);
    alg.addEventListener('change', draw);
    void draw();
    return h('div', { class: 'card' }, alg, a.el, o1, b.el, o2, info);
  };
  const miner = () => {
    const out = h('div', { class: 'lab-out', role: 'status' }, 'Pick a difficulty and start mining.');
    const data = field('Block data', 'prev=000a…; Alice pays Bob 1 BTC', () => undefined);
    const diff = h('select', { class: 'select', 'aria-label': 'Difficulty' }, [1, 2, 3, 4].map((n) => h('option', { value: String(n) }, `${n} leading zero${n > 1 ? 's' : ''}`)));
    diff.value = '3';
    const btn = h('button', { class: 'btn primary', onclick: async () => {
      btn.disabled = true;
      const target = '0'.repeat(Number(diff.value)), t0 = performance.now(), text = data.input.value;
      for (let nonce = 0; out.isConnected; nonce++) {
        const d = await sha('SHA-256', `${text}|${nonce}`);
        if (d.startsWith(target)) {
          out.textContent = `Nonce ${nonce} found after ${nonce + 1} hashes (${((performance.now() - t0) / 1000).toFixed(2)} s)\n${d}\nChecking it takes 1 hash.`;
          break;
        }
        if (nonce % 1000 === 999) {
          out.textContent = `Trying nonce ${nonce + 1}…`;
          await new Promise((r) => setTimeout(r));
        }
      }
      btn.disabled = false;
    } }, '⛏ Mine');
    return h('div', { class: 'card' }, h('p', null, 'Find a nonce so that the block’s SHA-256 hash starts with enough zeros. Each extra hexadecimal zero makes it about 16 times harder.'), data.el, h('div', { class: 'row wrap' }, diff, btn), out);
  };
  root.append(tabs([['Avalanche', avalanche], ['Miner', miner]]));
}

function pubkey(root: HTMLElement) {
  const num = (x: { input: HTMLInputElement }) => Number(x.input.value);
  const n = { type: 'number' };
  const rsa = () => {
    const out = h('div', { class: 'lab-out', role: 'status' });
    const p = field('Prime p', '3', draw, n), q = field('Prime q', '11', draw, n), e = field('Public exponent e', '3', draw, n), m = field('Message m (smaller than n)', '4', draw, n);
    function draw() {
      const [P, Q, E, M] = [p, q, e, m].map(num);
      const N = P * Q, phi = (P - 1) * (Q - 1);
      if (!isPrime(P) || !isPrime(Q) || P === Q || P > 9999 || Q > 9999) return void (out.textContent = 'p and q must be two different primes below 10,000.');
      if (!Number.isInteger(E) || E <= 1 || E >= phi || gcd(E, phi) !== 1) return void (out.textContent = `n = ${N}, φ(n) = ${phi}\ne must be between 1 and φ(n) and share no factor with ${phi}.`);
      if (!Number.isInteger(M) || M < 0 || M >= N) return void (out.textContent = `m must be a whole number from 0 to ${N - 1}.`);
      const d = modinv(E, phi), c = modpow(M, E, N);
      out.textContent = `n = p × q = ${N}\nφ(n) = (p−1)(q−1) = ${phi}\nPublic key  (e, n) = (${E}, ${N})\nPrivate key (d, n) = (${d}, ${N})   because e × d mod φ(n) = 1\n\nEncrypt: c = ${M}^${E} mod ${N} = ${c}\nDecrypt: m = ${c}^${d} mod ${N} = ${modpow(c, d, N)}`;
    }
    draw();
    return h('div', { class: 'card' }, h('p', { class: 'small muted' }, 'Real RSA uses 2048-bit or larger keys and random padding (OAEP).'), h('div', { class: 'lab-grid' }, p.el, q.el, e.el, m.el), out);
  };
  const dh = () => {
    const out = h('div', { class: 'lab-out', role: 'status' });
    const p = field('Public prime n', '11', draw, n), g = field('Public base g', '5', draw, n), a = field('Alice’s secret a', '3', draw, n), b = field('Bob’s secret b', '4', draw, n);
    function draw() {
      const [P, G, A, B] = [p, g, a, b].map(num);
      if (!isPrime(P) || P > 1e6 || [G, A, B].some((x) => !Number.isInteger(x) || x < 1 || x > 1e6)) return void (out.textContent = 'n must be a prime below 1,000,000; the others must be positive whole numbers.');
      const x = modpow(G, A, P), y = modpow(G, B, P);
      out.textContent = `Alice sends A = ${G}^${A} mod ${P} = ${x}\nBob sends   B = ${G}^${B} mod ${P} = ${y}\n\nAlice computes B^a mod n = ${modpow(y, A, P)}\nBob computes   A^b mod n = ${modpow(x, B, P)}\n\nAn eavesdropper sees n, g, A and B, but not a or b.`;
    }
    draw();
    return h('div', { class: 'card' }, h('p', { class: 'small muted' }, 'Without authentication, an attacker in the middle can run one exchange with each side.'), h('div', { class: 'lab-grid' }, p.el, g.el, a.el, b.el), out);
  };
  root.append(tabs([['RSA', rsa], ['Diffie-Hellman', dh]]));
}

// ---------- social engineering ----------

const MAILS: { from: string; subject: string; body: string; link?: string; bad: boolean; why: string }[] = [
  { from: 'IT Support <helpdesk@examp1e-corp.example>', subject: 'Your mailbox is full: act within 1 hour', body: 'Your account will be deleted today. Confirm your password to keep it.', link: 'http://examp1e-corp.example/login', bad: true, why: 'Look-alike domain (digit 1 for the letter l), artificial urgency, and a request for a password.' },
  { from: 'Example Corp HR <hr@example-corp.example>', subject: 'Holiday calendar published', body: 'The calendar for next year is on the intranet, under HR > Calendars. No action needed.', bad: false, why: 'Correct domain, no link, no pressure, and nothing is requested.' },
  { from: 'Parcel Service <tracking@parcel.example>', subject: 'Customs fee of 1.99 due', body: 'Your parcel is on hold. Pay the small fee to release it.', link: 'https://parcel.example.pay-fee.test/invoice', bad: true, why: 'Read a host name from the right: this link belongs to pay-fee.test, not parcel.example. A small fee is bait for card details.' },
  { from: 'The CEO <ceo.office.private@freemail.example>', subject: 'Confidential favour', body: 'I am in a meeting and can’t talk. Buy five gift cards and send me the codes. Do not tell anyone.', bad: true, why: 'CEO fraud: private address, authority, secrecy and an untraceable payment. Check through a channel you already know.' },
  { from: 'GitHub-style service <noreply@code-host.example>', subject: 'New sign-in to your account', body: 'We noticed a new sign-in. If this was you, ignore this message. If not, open the site from your bookmark and review your sessions.', bad: false, why: 'It asks for nothing and tells you to go there yourself. Still, typing the address is always safer than clicking.' },
  { from: 'Accounting <billing@supplier.example>', subject: 'Re: invoice 4471, new bank details', body: 'Our bank account has changed. Please send this month’s payment to the new account in the attachment.', bad: true, why: 'Classic invoice fraud, sometimes sent from a really hacked mailbox. Call the supplier on a known number before changing bank details.' },
  { from: 'Conference team <info@sec-conf.example>', subject: 'Your ticket', body: 'Attached: ticket.pdf.exe. Open it to see your QR code.', bad: true, why: 'Double extension: the file is a program, not a PDF.' },
  { from: 'Security team <security@example-corp.example>', subject: 'Phishing exercise results', body: 'Last month, 12% of us clicked. The report is on the intranet home page. Report suspicious emails with the button in your mail client.', bad: false, why: 'Internal domain, no link and no request for data. It points to the usual reporting channel.' },
  { from: 'Voicemail <no-reply@example-corp.example>', subject: 'You have 1 new voice message', body: 'Scan this QR code with your phone and sign in to listen.', bad: true, why: 'QR phishing moves you to a phone, outside company protection. A sender name and address can also be forged if SPF, DKIM and DMARC are not enforced.' },
];

function phish(root: HTMLElement) {
  let deck = shuffle(MAILS);
  root.append(h('p', { class: 'muted' }, 'All senders and domains here are made up.'), drill(() => {
    if (!deck.length) deck = shuffle(MAILS);
    const m = deck.pop()!;
    return {
      prompt: [h('div', { class: 'mail' }, h('div', { class: 'mail-head' }, h('div', null, h('b', null, 'From: '), m.from), h('div', null, h('b', null, 'Subject: '), m.subject)), h('div', { class: 'mail-body' }, m.body, m.link ? h('div', null, h('br'), h('u', null, 'Open'), h('div', { class: 'small muted' }, `Link target: ${m.link}`)) : null))],
      answer: m.bad ? 'Phishing: report it' : 'Looks legitimate', options: ['Phishing: report it', 'Looks legitimate'], explain: m.why,
    };
  }));
}

// ---------- interview ----------

function interview(root: HTMLElement) {
  const list = h('div');
  const topics = ['All', ...new Set(INTERVIEW.map((q) => q.topic))];
  const btns = topics.map((t) => h('button', { class: 'tab', onclick: () => show(t) }, t));
  const card = (q: (typeof INTERVIEW)[number]) => h('details', { class: 'qa' }, h('summary', null, q.q), h('p', null, rich(q.a)));
  function show(t: string) {
    btns.forEach((b, i) => b.classList.toggle('active', topics[i] === t));
    list.replaceChildren(...INTERVIEW.filter((q) => t === 'All' || q.topic === t).map(card));
  }
  show('All');
  root.append(h('p', { class: 'muted' }, 'Say your answer out loud first, then open the card to compare.'),
    h('button', { class: 'btn primary', onclick: () => list.replaceChildren(...sample(INTERVIEW, 5).map(card)) }, '🎲 5 random questions'), h('div', { class: 'tabs' }, btns), list);
}
