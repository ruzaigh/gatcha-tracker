import { Navigate, Route, Routes } from 'react-router';
import { JoinScreen } from './screens/JoinScreen';
import { LogPullsScreen } from './screens/logPulls/LogPullsScreen';
import { OverviewScreen } from './screens/overview/OverviewScreen';
import { SignInScreen } from './screens/SignInScreen';
import { useSession } from './session/SessionProvider';
import { Button } from './ui/Button';
import { NavBar } from './ui/NavBar';
import { Page } from './ui/Page';

/** Does the job of route guards: each session state only has the routes it's allowed. */
export function App() {
  const session = useSession();

  switch (session.status) {
    case 'loading':
      return <Page title="Loading…">{null}</Page>;
    case 'offline':
      return (
        <Page title="You're offline">
          <p>Connect to the internet to load your data.</p>
          <Button onClick={() => window.location.reload()}>Try again</Button>
        </Page>
      );
    case 'signedOut':
      return (
        <Routes>
          <Route path="/register" element={<SignInScreen key="register" mode="register" />} />
          <Route path="/sign-in" element={<SignInScreen key="signIn" mode="signIn" />} />
          <Route path="*" element={<Navigate to="/sign-in" replace />} />
        </Routes>
      );
    case 'needsInvite':
      return <JoinScreen uid={session.uid} suggestedName={session.suggestedName} />;
    case 'member':
      return (
        <Routes>
          <Route element={<NavBar />}>
            <Route path="/" element={<OverviewScreen uid={session.uid} />} />
          </Route>
          <Route path="/log" element={<LogPullsScreen uid={session.uid} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      );
  }
}
