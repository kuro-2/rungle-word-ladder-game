/** Ready-made lines, sent by number. New ones go at the end. */
export const REACTIONS = [
  'Nice one!', 'Hmm, tricky', 'Oops, sorry', 'Good game',
  'Too slow!', 'Is that all you got?', 'I saw that coming', 'Beat that!', 'Tick tock...', 'My gran climbs faster',
] as const;
export const CHAT_MAX = 300;
/** How long to wait for someone who lost connection. */
export const GRACE_MS = 45_000;
/** How long someone playing a bot has to answer "Someone's here". */
export const MATCH_ANSWER_MS = 15_000;
export const AVATAR_COUNT = 8;
export const NAME_MAX = 14;
