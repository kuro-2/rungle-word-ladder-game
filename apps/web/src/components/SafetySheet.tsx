import type { ReportReason } from '@rungle/shared/protocol';
import { useState } from 'react';
import { api, errorText } from '../net/api';
import { Button } from './Button';
import { Sheet } from './ui';

const REASONS: [ReportReason, string][] = [['rude_name', 'Rude name'], ['annoying', 'Being annoying'], ['cheating', 'Cheating'], ['other', 'Something else']];

export function SafetySheet({ person, roomCode, onClose, onBlocked }: { person: { id: string; name: string }; roomCode?: string; onClose: () => void; onBlocked: () => void }) {
  const [step, setStep] = useState<'start' | 'why' | 'sent'>('start');
  const [error, setError] = useState('');
  const run = (work: Promise<unknown>, then: () => void) => work.then(then, (e) => setError(errorText(e)));
  return (
    <Sheet label={`Report or block ${person.name}`} onClose={onClose}>
      <h2>{step === 'sent' ? 'Thanks for telling us' : step === 'why' ? `Report ${person.name}` : person.name}</h2>
      {step === 'start' && <>
        <p>Blocking ends this game at once. You won't be matched again and they can't add you.</p>
        <Button size="medium" onClick={() => run(api('POST', `/blocks/${person.id}`), onBlocked)}>Block {person.name}</Button>
        <Button size="medium" tone="sky" onClick={() => setStep('why')}>Report {person.name}</Button>
      </>}
      {step === 'why' && REASONS.map(([reason, text]) => (
        <Button key={reason} size="medium" tone="sky" onClick={() => run(api('POST', '/reports', { playerId: person.id, reason, roomCode }), () => setStep('sent'))}>{text}</Button>
      ))}
      {step === 'sent' && <>
        <p>We saved your report. Do you want to block {person.name} too?</p>
        <Button size="medium" onClick={() => run(api('POST', `/blocks/${person.id}`), onBlocked)}>Block {person.name}</Button>
      </>}
      {error && <p role="alert" style={{ color: 'var(--bad)' }}>{error}</p>}
      <Button size="medium" tone="white" onClick={onClose}>{step === 'sent' ? 'No, just the report' : 'Close'}</Button>
    </Sheet>
  );
}
