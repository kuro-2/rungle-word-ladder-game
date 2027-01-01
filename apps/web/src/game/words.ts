import { currentWord, type Ladder } from '@rungle/shared';

/** Says why a word was refused. Works for the phone's own check and the server's answer. */
export function rejectText(code: string, word: string, ladder: Ladder): string {
  if (word === currentWord(ladder)) return 'That is the same word.';
  switch (code) {
    case 'NOT_A_WORD': return `${word} isn't in our word list.`;
    case 'CANT_CHECK': return `We couldn't check ${word} just now. Try another word.`;
    case 'ALREADY_USED': return `${word} is already on the ladder.`;
    case 'BANNED': return `${word} was taken off this ladder. Try another word.`;
    case 'NOT_ONE_LETTER': return 'Change just one letter.';
    case 'WRONG_LENGTH': return `Words here have ${ladder.start.length} letters.`;
    case 'NOT_YOUR_TURN': return "It isn't your turn yet.";
    case 'NOT_PLAYING': return 'This ladder is already finished.';
    case 'STALE': return 'The ladder just changed. Take another look.';
    case 'TOO_FAST': return 'That was quick! Wait a moment, then try again.';
    default: return "That didn't go through. Try again.";
  }
}
