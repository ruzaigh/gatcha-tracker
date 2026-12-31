import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { register, sendPasswordReset, signIn, signInWithGoogle } from '../data/session';
import { Button } from '../ui/Button';
import { Notice } from '../ui/Notice';
import { Page } from '../ui/Page';
import { TextField } from '../ui/TextField';
import { useAction } from '../ui/useAction';

const TEXT = {
  signIn: { title: 'Sign in', other: 'Create an account', otherPath: '/register', password: 'current-password' },
  register: { title: 'Create an account', other: 'I already have an account', otherPath: '/sign-in', password: 'new-password' },
};

export function SignInScreen({ mode }: { mode: 'signIn' | 'register' }) {
  const text = TEXT[mode];
  const [email, setEmail] = useState('');
  const [resetSent, setResetSent] = useState(false);
  const { busy, error, run } = useAction();

  // No redirect needed here: signing in changes the session, and App swaps the screen.
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get('password'));
    void run(() => (mode === 'signIn' ? signIn(email.trim(), password) : register(email.trim(), password)));
  }

  function resetPassword() {
    void run(async () => {
      await sendPasswordReset(email.trim());
      setResetSent(true);
    });
  }

  return (
    <Page title={text.title}>
      {mode === 'register' && <p className="muted">You'll need an invite code for the next step.</p>}
      <form onSubmit={submit}>
        <TextField
          label="Email" type="email" name="email" autoComplete="email" required
          value={email} onChange={(event) => setEmail(event.target.value)}
        />
        <TextField
          label="Password" type="password" name="password" autoComplete={text.password} required
          minLength={mode === 'register' ? 6 : undefined}
          hint={mode === 'register' ? 'At least 6 characters' : undefined}
        />
        {error && <Notice>{error.message}</Notice>}
        {resetSent && <p role="status">If that email has an account, a reset link is on its way.</p>}
        <Button type="submit" disabled={busy}>{busy ? 'One moment…' : text.title}</Button>
      </form>
      <Button variant="outline" disabled={busy} onClick={() => void run(signInWithGoogle)}>
        Continue with Google
      </Button>
      {mode === 'signIn' && (
        <Button variant="link" disabled={busy || !email} onClick={resetPassword}>
          {email ? 'Forgot your password?' : 'Forgot your password? Enter your email first'}
        </Button>
      )}
      <Link to={text.otherPath} style={{ alignSelf: 'center', padding: '12px 4px', fontWeight: 700, color: 'var(--link)' }}>
        {text.other}
      </Link>
    </Page>
  );
}
