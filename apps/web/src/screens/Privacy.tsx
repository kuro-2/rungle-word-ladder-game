import { BRAND } from '@rungle/shared';
import { ScreenHeader } from '../components/ui';
import css from './Forms.module.css';

export const Privacy = () => (
  <main className={`${css.page} ${css.prose}`}>
    <ScreenHeader title="Privacy" back="/me" />
    <p>{BRAND.name} keeps only what it needs to run your games.</p>
    <h2>What we store</h2>
    <ul>
      <li>The name and face you pick, and your username</li>
      <li>Your friends, and people you block or report</li>
      <li>Finished games with other people: the words, who won and when</li>
      <li>Chat messages, for 30 days, so you can both read them</li>
      <li>If someone reports a player: that player's last messages to them</li>
      <li>When you last played, so friends can see it</li>
      <li>If you sign in with Google: an ID number from Google. Not your email, name or photo</li>
    </ul>
    <h2>What we don't do</h2>
    <ul>
      <li>No ads and no tracking</li>
      <li>We don't read your chats or use them for anything else. They are not end-to-end encrypted</li>
      <li>In games with people you don't know, we hide phone numbers, emails and links</li>
      <li>We never show your location or email to anyone</li>
    </ul>
    <h2>On your phone</h2>
    <p>Bot and solo games stay on your phone. So does the key that keeps you signed in.</p>
    <h2>Words we look up</h2>
    <p>If you try a word we don't carry, we ask <a href="https://en.wiktionary.org" target="_blank" rel="noreferrer">Wiktionary</a>, the open dictionary. It gets only the word, and your internet address as with any website. Its meanings are shared under <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA</a>.</p>
    <h2>How long</h2>
    <p>Open games go a day after the last move. Everything else stays until you delete your account from the Me screen. That removes it at once.</p>
  </main>
);
