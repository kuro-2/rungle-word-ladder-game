import { englishDataset, englishRecommendedTransformers, RegExpMatcher } from 'obscenity';

const matcher = new RegExpMatcher({ ...englishDataset.build(), ...englishRecommendedTransformers });
/** Also looks past dots and spaces, as in "f.u c.k". */
export const isRude = (name: string): boolean => matcher.hasMatch(name) || matcher.hasMatch(name.replace(/[^\p{L}\p{N}]/gu, ''));
