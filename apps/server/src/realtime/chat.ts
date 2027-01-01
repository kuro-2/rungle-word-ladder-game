import { englishDataset, englishRecommendedTransformers, RegExpMatcher } from 'obscenity';

const rude = new RegExpMatcher({ ...englishDataset.build(), ...englishRecommendedTransformers });
const CONTACT = [
  /[^\s@]+@[^\s@]+\.[^\s@]+/g, // email
  /\b(?:https?:\/\/|www\.)\S+/gi, // link
  /\b[a-z0-9-]+\.(?:com|net|org|io|in|me|co|app|gg|ly|xyz|info|dev|link|tv)\b(?:\/\S*)?/gi,
  /\+?\d(?:[\s().-]*\d){6,}/g, // phone number
];
const stars = (s: string) => '*'.repeat(Math.min(s.length, 8));

/** Hides rude words for everyone. Strangers also cannot pass on ways to reach each other. */
export function tidy(text: string, friends: boolean): string {
  let out = text;
  if (!friends) for (const pattern of CONTACT) out = out.replace(pattern, stars);
  const letters = out.split('');
  for (const { startIndex, endIndex } of rude.getAllMatches(out)) for (let i = startIndex; i <= endIndex; i++) if (letters[i] !== ' ') letters[i] = '*';
  return letters.join('');
}
