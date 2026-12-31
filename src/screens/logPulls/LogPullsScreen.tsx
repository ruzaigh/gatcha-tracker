import { useCallback } from 'react';
import { getCurrentBanners, getGames } from '../../data/games';
import { getPity } from '../../data/pulls';
import { Button } from '../../ui/Button';
import { Notice } from '../../ui/Notice';
import { Page } from '../../ui/Page';
import { useLoad } from '../../ui/useLoad';
import { LogPullsForm } from './LogPullsForm';
import { buildTargets } from './targets';

export function LogPullsScreen({ uid }: { uid: string }) {
  const load = useCallback(async () => {
    const [games, banners, pity] = await Promise.all([getGames(), getCurrentBanners(), getPity(uid)]);
    return { targets: buildTargets(games, banners), pity };
  }, [uid]);
  const { data, error, retry } = useLoad(load);

  if (error) {
    return (
      <Page title="Log pulls">
        <Notice>{error.message}</Notice>
        <Button onClick={retry}>Try again</Button>
      </Page>
    );
  }
  if (!data) return <Page title="Loading…">{null}</Page>;
  if (!data.targets.length) return <Page title="Log pulls"><p>No games have been set up yet.</p></Page>;
  return <LogPullsForm uid={uid} targets={data.targets} initialPity={data.pity} />;
}
