// Builds the word lists, meanings and suggested puzzles. No database or paid API needed.
//   npm i -D word-list wordnet-db subtlex-word-frequencies
//   node scripts/build-dictionary.mjs [outDir]      (default: apps/web/public/dict)
// Writes for N = 3,4,5,6:
//   <N>.json          { "WORD": ["BASE or empty", ["noun","meaning"], ...up to 3], ... }  every accepted word
//   everyday-<N>.json ['WORD', ...]  common words: used by bots, hints and the best route
//   puzzles-<N>.json  [ ["START","END",shortestSwaps,"easy|medium|hard"], ... ]           always solvable
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(path.join(process.cwd(), 'package.json'));
const here = path.dirname(fileURLToPath(import.meta.url));
const out = process.argv[2] ?? 'apps/web/public/dict';
fs.mkdirSync(out, { recursive: true });

const words = fs.readFileSync(path.join(process.cwd(), 'node_modules/word-list/words.txt'), 'utf8').split('\n');
const freq = new Map(require('subtlex-word-frequencies').map((x) => [x.word.toLowerCase(), x.count]));
const { _note, _irregular: irregular, ...extra } = JSON.parse(fs.readFileSync(path.join(here, 'extra-definitions.json'), 'utf8'));

// ---- WordNet: senses sorted by how often each is used
const dir = require('wordnet-db').path;
const POS = { 1: 'noun', 2: 'verb', 3: 'adj', 4: 'adv', 5: 'adj' };
const data = Object.fromEntries(['noun', 'verb', 'adj', 'adv'].map((p) => [p, fs.readFileSync(path.join(dir, 'data.' + p))]));
const senses = new Map();
for (const line of fs.readFileSync(path.join(dir, 'index.sense'), 'utf8').split('\n')) {
  const [key, offset, num, tags] = line.split(' ');
  if (!key) continue;
  const [lemma, rest] = key.split('%');
  if (!senses.has(lemma)) senses.set(lemma, []);
  senses.get(lemma).push({ pos: POS[rest[0]], offset: +offset, score: +tags * 1000 - +num });
}
for (const list of senses.values()) list.sort((a, b) => b.score - a.score);
const RUDE = /sex|genital|intercourse|offensive|slur|breast|prostitut|penis|vulgar|obscene|ethnic/i;
const gloss = ({ pos, offset }) => {
  const line = data[pos].toString('utf8', offset, data[pos].indexOf(10, offset));
  return (line.split('| ')[1] ?? '').split(';')[0].replace(/\s*\([^)]*\)\s*/g, ' ').trim();
};
const meanings = (lemma) => (senses.get(lemma) ?? []).map((s) => [s.pos, gloss(s)]).filter((m) => m[1] && !RUDE.test(m[1])).slice(0, 3);

// ---- word -> dictionary form
const RULES = [[/ies$/, 'y'], [/ied$/, 'y'], [/ier$/, 'y'], [/iest$/, 'y'], [/s$/, ''], [/es$/, ''], [/([b-z])\1(ed|er|est|ing)$/, '$1'],
  [/ed$/, 'e'], [/ed$/, ''], [/ing$/, 'e'], [/ing$/, ''], [/er$/, 'e'], [/er$/, ''], [/est$/, 'e'], [/est$/, '']];
function entry(w) {
  if (extra[w]) return extra[w];
  if (irregular[w]) return [irregular[w], ...meanings(irregular[w])];
  const own = meanings(w);
  if (own.length) return ['', ...own];
  for (const [re, to] of RULES) if (re.test(w)) { const b = w.replace(re, to); if (b.length > 1 && meanings(b).length) return [b, ...meanings(b)]; }
  return ['']; // valid word, no meaning available
}

const near = (w, set) => { const r = []; for (let i = 0; i < w.length; i++) for (let c = 97; c < 123; c++) { const x = w.slice(0, i) + String.fromCharCode(c) + w.slice(i + 1); if (x !== w && set.has(x)) r.push(x); } return r; };
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
// names and places (Berlin, Martin) are capitalised in WordNet's data files
const isName = (w) => { const s = (senses.get(w) ?? [])[0]; if (!s) return false; const line = data[s.pos].toString('utf8', s.offset, data[s.pos].indexOf(10, s.offset)).split('| ')[0].split(' '); return line.includes(w[0].toUpperCase() + w.slice(1)); };
const isPlural = (w) => /[^s]s$/.test(w) && w.length > 3 && (senses.has(w.slice(0, -1)) || senses.has(w.replace(/es$/, '')));
const GRIM = new Set('sucker bastard pope jew dope booze whip slave enemy cancer dead died kill hell damn hate guns gun bomb drug gore corpse coffin murder hooker hung blood death'.split(' '));

for (const N of [3, 4, 5, 6]) {
  const list = words.filter((w) => w.length === N);
  const dict = Object.fromEntries(list.map((w) => [w, entry(w)]));
  fs.writeFileSync(path.join(out, `${N}.json`), JSON.stringify(Object.fromEntries(Object.entries(dict).map(([w, [b, ...m]]) => [w.toUpperCase(), [b.toUpperCase(), ...m]]))));
  // suggested puzzles are solvable with everyday words only
  const common = new Set(list.filter((w) => (freq.get(w) ?? 0) >= 50 && dict[w].length > 1));
  fs.writeFileSync(path.join(out, `everyday-${N}.json`), JSON.stringify([...common].map((w) => w.toUpperCase())));
  const ends = [...common].filter((w) => (freq.get(w) ?? 0) >= 400 && !dict[w][0] && dict[w][1][0] === 'noun' && !GRIM.has(w) && !isName(w) && !isPlural(w));
  const puzzles = [], seen = new Set();
  for (let tries = 0; tries < 6000 && puzzles.length < 400; tries++) {
    const a = ends[Math.floor(rnd() * ends.length)];
    const dist = new Map([[a, 0]]), q = [a];
    for (const w of q) for (const n of near(w, common)) if (!dist.has(n)) { dist.set(n, dist.get(w) + 1); q.push(n); }
    const goals = ends.filter((w) => dist.get(w) >= 3 && dist.get(w) <= 9 && !seen.has(a + w));
    if (!goals.length) continue;
    const b = goals[Math.floor(rnd() * goals.length)], d = dist.get(b);
    seen.add(a + b);
    puzzles.push([a.toUpperCase(), b.toUpperCase(), d, d <= 4 ? 'easy' : d <= 6 ? 'medium' : 'hard']);
  }
  fs.writeFileSync(path.join(out, `puzzles-${N}.json`), JSON.stringify(puzzles));
  const noMeaning = list.filter((w) => dict[w].length === 1).length;
  console.log(`${N} letters: ${list.length} words, ${noMeaning} without a meaning, ${common.size} everyday words, ${puzzles.length} puzzles`);
}
