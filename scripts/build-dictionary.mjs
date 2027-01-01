// Builds the word data the game carries, so play is instant and works with no internet.
// Words missing here are checked live (packages/shared/src/words/lookup.ts). Puzzles are made while playing.
//   npm run dict [outDir]      (default: apps/web/public/dict)
// Writes <N>.txt for N = 3,4,5,6. Each line, split by tabs:
//   WORD  level (1 accepted, 2 everyday, 3 may start or end a puzzle)  base word or empty  kind:meaning (up to 3)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { UNSAID } from '../packages/shared/src/words/unsaid.ts';
const require = createRequire(path.join(process.cwd(), 'package.json'));
const here = path.dirname(fileURLToPath(import.meta.url));
const out = process.argv[2] ?? 'apps/web/public/dict';
fs.mkdirSync(out, { recursive: true });

const safe = fs.readFileSync(path.join(process.cwd(), 'node_modules/word-list/words.txt'), 'utf8').split('\n');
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
const meanings = (lemma, rude = false) => (senses.get(lemma) ?? []).map((s) => [s.pos, gloss(s)]).filter((m) => m[1] && RUDE.test(m[1]) === rude).slice(0, 3);

// ---- slang, swear words and short forms
const slang = new Map(fs.readFileSync(path.join(here, 'slang.txt'), 'utf8').split(/\r?\n/).filter((l) => l && !l.startsWith('#')).map((l) => l.split('\t')));

// ---- word -> dictionary form
const RULES = [[/ies$/, 'y'], [/ied$/, 'y'], [/ier$/, 'y'], [/iest$/, 'y'], [/s$/, ''], [/es$/, ''], [/([b-z])\1(ed|er|est|ing)$/, '$1'],
  [/ed$/, 'e'], [/ed$/, ''], [/ing$/, 'e'], [/ing$/, ''], [/er$/, 'e'], [/er$/, ''], [/est$/, 'e'], [/est$/, '']];
function entry(w) {
  if (extra[w]) return extra[w];
  if (irregular[w]) return [irregular[w], ...meanings(irregular[w])];
  const own = meanings(w);
  if (own.length) return ['', ...own];
  for (const [re, to] of RULES) if (re.test(w)) { const b = w.replace(re, to); if (b.length > 1 && meanings(b).length) return [b, ...meanings(b)]; }
  return ['', ...meanings(w, true)]; // a rude meaning only when there is no other, or none at all
}

/** Adds the slang meaning after the ordinary ones, so CAP is a hat first. */
function withSlang(w, [base, ...own]) {
  const said = slang.get(w);
  return said ? [own.length ? base : '', ...own.slice(0, 2), [said.slice(0, said.indexOf(':')), said.slice(said.indexOf(':') + 1)]] : [base, ...own];
}

// names and places (Berlin, Martin) are capitalised in WordNet's data files
const isName = (w) => { const s = (senses.get(w) ?? [])[0]; if (!s) return false; const line = data[s.pos].toString('utf8', s.offset, data[s.pos].indexOf(10, s.offset)).split('| ')[0].split(' '); return line.includes(w[0].toUpperCase() + w.slice(1)); };
const isPlural = (w) => /[^s]s$/.test(w) && w.length > 3 && (senses.has(w.slice(0, -1)) || senses.has(w.replace(/es$/, '')));
const GRIM = new Set('sucker bastard pope jew dope booze whip slave enemy cancer dead died kill hell damn hate guns gun bomb drug gore corpse coffin murder hooker hung blood death pimp lynch naked nude kidnap casket scalp stab grave tomb loser idiot moron stupid ugly fatty drunk drugs crack weed opium heroin terror victim hostage nazi racist suicide poison cocaine virgin tumor devil satan demon batman'.split(' '));

// The word-list package leaves out every word its makers found rude, and many innocent ones with them (PAWN, LUST, SNATCH).
// Everything ordinary in WordNet goes back in, with its common forms. Those are accepted but never suggested.
const isOrdinary = (w) => (senses.get(w) ?? []).some((s) => data[s.pos].toString('utf8', s.offset, data[s.pos].indexOf(10, s.offset)).split('| ')[0].split(' ').some((x) => x.replace(/\(.*/, '') === w));
const suggested = new Set(safe);
const more = new Set([...senses.keys()].filter((w) => /^[a-z]{3,6}$/.test(w) && !suggested.has(w) && isOrdinary(w)));
const baseOf = (w) => RULES.filter(([re]) => re.test(w)).map(([re, to]) => w.replace(re, to)).find((b) => b.length > 2 && more.has(b));
const forms = [...freq.keys()].filter((w) => /^[a-z]{3,6}$/.test(w) && !suggested.has(w) && !more.has(w) && baseOf(w));
const words = [...new Set([...safe, ...more, ...forms, ...slang.keys(), ...[...UNSAID].map((w) => w.toLowerCase())])].sort();
console.log(`added back: ${more.size} words and ${forms.length} forms`);

for (const N of [3, 4, 5, 6]) {
  const count = { 1: 0, 2: 0, 3: 0 };
  let noMeaning = 0;
  const lines = words.filter((w) => w.length === N).map((w) => {
    const plain = entry(w), kind = extra[w] || (plain[1] && !RUDE.test(plain[1][1])); // slang and rude meanings never make a word everyday
    const [base, ...senseList] = withSlang(w, plain);
    const seen = freq.get(w) ?? 0;
    const everyday = suggested.has(w) && !UNSAID.has(w.toUpperCase()) && seen >= 50 && plain.length > 1 && Boolean(kind);
    const end = everyday && seen >= 150 && !base && senseList[0][0] !== 'other' && !GRIM.has(w) && !isName(w) && !isPlural(w);
    const level = end ? 3 : everyday ? 2 : 1;
    count[level]++;
    if (!senseList.length) noMeaning++;
    return [w.toUpperCase(), level, base.toUpperCase(), ...senseList.map(([kind, text]) => `${kind}:${text.replace(/\s+/g, ' ')}`)].join('\t');
  });
  fs.writeFileSync(path.join(out, `${N}.txt`), lines.join('\n') + '\n');
  console.log(`${N} letters: ${lines.length} words, ${noMeaning} without a meaning, ${count[2] + count[3]} everyday, ${count[3]} can start or end a puzzle`);
}
