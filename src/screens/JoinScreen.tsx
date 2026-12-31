import type { FormEvent } from 'react';
import { join, signOut } from '../data/session';
import { Button } from '../ui/Button';
import { Notice } from '../ui/Notice';
import { Page } from '../ui/Page';
import { TextField } from '../ui/TextField';
import { useAction } from '../ui/useAction';

export function JoinScreen({ uid, suggestedName }: { uid: string; suggestedName: string }) {
  const { busy, error, run } = useAction();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const field = (name: string) => String(form.get(name)).trim();
    void run(() => join(uid, field('displayName'), field('inviteCode')));
  }

  return (
    <Page title="Enter your invite code">
      <p>Gacha Tracker is invite only. Ask whoever told you about it for the code.</p>
      <form onSubmit={submit}>
        <TextField
          label="Your name" name="displayName" autoComplete="nickname" required maxLength={40}
          pattern=".*\S.*" title="Enter a name" defaultValue={suggestedName.slice(0, 40)}
        />
        <TextField label="Invite code" name="inviteCode" autoComplete="off" autoCapitalize="none" spellCheck={false} required />
        {error && <Notice>{error.message}</Notice>}
        <Button type="submit" disabled={busy}>{busy ? 'Checking…' : 'Join'}</Button>
      </form>
      <Button variant="link" onClick={() => void run(signOut)}>Use a different account</Button>
    </Page>
  );
}
