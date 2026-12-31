import { useCallback, useState } from 'react';
import { Link } from 'react-router';
import { getCurrentBanners, getGames } from '../../data/games';
import { correctPity, getLastPull, getPity, undoPull, type SavedPull } from '../../data/pulls';
import { signOut } from '../../data/session';
import { describeHeadline, plural } from '../../domain/describe';
import { poolsOf, type PoolRef } from '../../domain/pools';
import { formatPast } from '../../domain/time';
import { EMPTY_PITY, pityKey, type PityState } from '../../domain/types';
import { Button } from '../../ui/Button';
import { Notice } from '../../ui/Notice';
import { useAction } from '../../ui/useAction';
import { useLoad } from '../../ui/useLoad';
import { CorrectPity } from './CorrectPity';
import { EndingSoon } from './EndingSoon';
import styles from './Overview.module.css';
import { PoolRow } from './PoolRow';
import { PullSheet } from './PullSheet';

const keyOf = ({ game, poolKey }: PoolRef) => pityKey(game.id, poolKey);

/** About 20 small reads: games and banners once per visit, then pity and the last pull. */
export function OverviewScreen({ uid }: { uid: string }) {
  const load = useCallback(async () => {
    const [games, banners, pity, lastPull] = await Promise.all([
      getGames(), getCurrentBanners(), getPity(uid), getLastPull(uid),
    ]);
    return { games, banners, pity, lastPull };
  }, [uid]);
  const { data, error, retry, reload } = useLoad(load);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [correcting, setCorrecting] = useState(false);
  const undo = useAction();
  const leave = useAction();

  if (error) {
    return (
      <main className={styles.screen}>
        <h1>Overview</h1>
        <Notice>{error.message}</Notice>
        <Button onClick={retry}>Try again</Button>
      </main>
    );
  }
  if (!data) return <main className={styles.screen}><p role="status">Loading…</p></main>;

  const { games, banners, pity, lastPull } = data;
  const pools = games.flatMap(poolsOf);
  const pityOf = (target: PoolRef) => pity.get(keyOf(target)) ?? EMPTY_PITY;
  const share = (target: PoolRef) => pityOf(target).count / target.pool.hardPity;
  const started = pools.filter((target) => pity.has(keyOf(target))).sort((a, b) => share(b) - share(a));

  // Start on the pool that's closest to its limit.
  const selected = pools.find((target) => keyOf(target) === selectedKey) ?? started[0] ?? pools[0];
  if (!selected) return <main className={styles.screen}><p>No games have been set up yet.</p></main>;
  const { title, note } = describeHeadline(selected.pool, pityOf(selected));
  const running = banners.filter((banner) => banner.endsAt > new Date());

  function select(target: PoolRef) {
    setSelectedKey(keyOf(target));
    window.scrollTo({ top: 0 });
  }

  async function saveCorrection(target: PoolRef, value: PityState) {
    await correctPity(uid, target.game.id, target.poolKey, value);
    await reload();
    setCorrecting(false);
  }

  return (
    <main className={styles.screen}>
      <div role="group" aria-label="Game" className={styles.tabs}>
        {games.map((game) => (
          <button
            key={game.id} type="button" aria-pressed={game === selected.game}
            onClick={() => select(started.find((target) => target.game === game) ?? poolsOf(game)[0]!)}
          >
            {game.name}
          </button>
        ))}
      </div>

      <div className={styles.top}>
        <section className={styles.hero}>
          <div className={styles.heroText}>
            <h1>{title}</h1>
            <p>{note}</p>
            <div className={styles.heroActions}>
              <Link to={`/log?pool=${keyOf(selected)}`}>Log pulls</Link>
              <button type="button" onClick={() => setCorrecting(true)}>
                Correct {selected.pool.resetsOnTop ? 'pity' : 'tickets'}
              </button>
            </div>
          </div>
          <PullSheet pool={selected.pool} count={pityOf(selected).count} />
        </section>
        <EndingSoon banners={running} games={games} />
      </div>

      <section className={styles.card}>
        <h2>Pity across your games</h2>
        {started.length === 0 && <p>Log a pull, or correct your pity above, and each pool shows up here.</p>}
        <ul>
          {started.map((target) => (
            <PoolRow key={keyOf(target)} target={target} pity={pityOf(target)} onSelect={() => select(target)} />
          ))}
        </ul>
      </section>

      {lastPull && (
        <section className={styles.last}>
          <h2>Last logged</h2>
          <p>{describePull(lastPull, pools)}</p>
          {undo.error && <Notice>{undo.error.message}</Notice>}
          {pity.get(pityKey(lastPull.gameId, lastPull.poolKey))?.lastPullId === lastPull.id && (
            <Button
              variant="outline" disabled={undo.busy}
              onClick={() => void undo.run(async () => {
                await undoPull(uid, lastPull.id);
                await reload();
              })}
            >
              {undo.busy ? 'Undoing…' : 'Undo'}
            </Button>
          )}
        </section>
      )}

      {leave.error && <Notice>{leave.error.message}</Notice>}
      <Button variant="link" disabled={leave.busy} onClick={() => void leave.run(signOut)}>Sign out</Button>

      {correcting && (
        <CorrectPity
          target={selected} pity={pityOf(selected)}
          onSave={(value) => saveCorrection(selected, value)} onClose={() => setCorrecting(false)}
        />
      )}
    </main>
  );
}

function describePull(pull: SavedPull, pools: PoolRef[]): string {
  const target = pools.find((t) => t.game.id === pull.gameId && t.poolKey === pull.poolKey);
  const top = target?.pool.topRarity ?? '5★';
  const result = pull.hits.length ? pull.hits.map((hit) => `${top} ${hit.name}`).join(', ') : `No ${top}`;
  return `${plural(pull.size, 'pull')} on ${target?.game.name ?? pull.gameId}, ${target?.pool.name ?? pull.poolKey}, `
    + `${formatPast(pull.pulledAt)}. ${result}.`;
}
