import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { getPity, savePull, undoPull } from '../../data/pulls';
import { previewPulls, type BatchSize } from '../../domain/pullRules';
import { EMPTY_PITY, pityKey, type Pity } from '../../domain/types';
import { Button } from '../../ui/Button';
import { Notice } from '../../ui/Notice';
import { useAction } from '../../ui/useAction';
import { useOnline } from '../../ui/useOnline';
import { describePrompt, describeResult, plural } from '../../domain/describe';
import styles from './LogPulls.module.css';
import { PullDots } from './PullDots';
import { TargetPicker } from './TargetPicker';
import { buildChoices, resolveHits, type Target } from './targets';
import { emptyDraft, useDraft } from './useDraft';
import { useStandardItems } from './useStandardItems';
import { WhoWasIt } from './WhoWasIt';

interface Props {
  uid: string;
  targets: Target[];
  initialPity: Map<string, Pity>;
}

const SIZES: BatchSize[] = [1, 10];

export function LogPullsForm({ uid, targets, initialPity }: Props) {
  const [search] = useSearchParams();
  const [pity, setPity] = useState(initialPity);
  const [draft, setDraft] = useDraft(uid, targets, initialPity, search.get('pool'));
  /** Pity after the save, while this entry can still be undone. */
  const [saved, setSaved] = useState<Pity | null>(null);
  const { busy, error, run } = useAction();
  const online = useOnline();

  // Everything below is worked out from that state on each render, like computed() signals.
  const target = targets.find((t) => t.key === draft.targetKey)!;
  const { game, pool, poolKey } = target;
  const before = pity.get(pityKey(game.id, poolKey)) ?? EMPTY_PITY;

  // The names are only needed once something landed, so most entries never load them.
  const needsNames = draft.marked.length > 0 && pool.featuredOdds !== 'always';
  const names = useStandardItems(needsNames ? game.id : null);

  const hits = resolveHits(pool, before, draft.size, draft.marked, buildChoices(target, names.data ?? []));
  const preview = previewPulls(pool, before, draft.size, hits);
  const result = describeResult(pool, preview);

  function toggleHit(position: number) {
    const marked = draft.marked.some((hit) => hit.position === position)
      ? draft.marked.filter((hit) => hit.position !== position)
      : [...draft.marked, { position, choiceKey: null }];
    setDraft({ ...draft, marked });
  }

  function choose(position: number, choiceKey: string) {
    setDraft({
      ...draft,
      marked: draft.marked.map((hit) => (hit.position === position ? { position, choiceKey } : hit)),
    });
  }

  function save() {
    void run(async () => {
      try {
        const after = await savePull(uid, {
          pullId: draft.pullId,
          gameId: game.id,
          poolKey,
          bannerId: target.banner?.id ?? null,
          size: draft.size,
          hits: hits.map(({ position, choice }) => ({
            position, itemId: choice!.itemId, name: choice!.name, featured: choice!.featured,
          })),
          before,
        });
        setSaved(after);
      } catch (cause) {
        // Another device got there first: show the real pity under the same entry.
        if ((cause as { code?: string }).code === 'stale') setPity(await getPity(uid));
        throw cause;
      }
    });
  }

  function undo() {
    void run(async () => {
      const restored = await undoPull(uid, draft.pullId);
      setPity(new Map(pity).set(pityKey(game.id, poolKey), restored));
      setDraft({ ...draft, pullId: emptyDraft(draft.targetKey, draft.size).pullId });
      setSaved(null);
    });
  }

  function logMore() {
    if (saved) setPity(new Map(pity).set(pityKey(game.id, poolKey), saved));
    setSaved(null);
    setDraft(emptyDraft(draft.targetKey, draft.size));
  }

  return (
    <main className={styles.screen}>
      <header className={styles.header}>
        <h1>Log pulls</h1>
        <Link to="/" className={styles.close}>Close</Link>
      </header>

      <fieldset className={styles.form} disabled={busy || saved !== null}>
        <legend className={styles.hiddenLegend}>Your pulls</legend>
        <TargetPicker
          targets={targets} selected={target} pity={saved ?? before}
          onSelect={(targetKey) => setDraft(emptyDraft(targetKey, draft.size))}
        />

        <div role="group" aria-label="How many pulls" className={styles.sizes}>
          {SIZES.map((size) => (
            <button
              key={size} type="button" className={styles.size} aria-pressed={draft.size === size}
              onClick={() => setDraft({ ...draft, size, marked: [] })}
            >
              {plural(size, 'pull')}
            </button>
          ))}
        </div>

        <PullDots
          prompt={describePrompt(pool, draft.size)} topRarity={pool.topRarity}
          counts={preview.counts} marked={draft.marked.map((hit) => hit.position)} onToggle={toggleHit}
        />

        {names.error && (
          <Notice>
            Couldn't load the names. {names.error.message}{' '}
            <Button variant="link" onClick={names.retry}>Try again</Button>
          </Notice>
        )}
        {needsNames && !names.data && !names.error
          ? <p role="status">Loading names…</p>
          : hits.map((hit) => (
            <WhoWasIt
              key={hit.position} hit={hit} title={hits.length > 1 ? `Who was pull ${hit.position}?` : 'Who was it?'}
              onChoose={(choiceKey) => choose(hit.position, choiceKey)}
            />
          ))}
      </fieldset>

      <footer className={styles.footer}>
        {error && <Notice>{error.message}{error.code === 'offline' && ' Your entry is still here.'}</Notice>}
        {!online && !error && (
          <p role="status">You're offline. You can fill this in now and save it when you're back.</p>
        )}
        <div aria-live="polite">
          <p className={styles.resultTitle}>
            {saved ? `Saved. ${pool.resetsOnTop ? `Pity is now ${saved.count}` : `You have ${saved.count} tickets`}` : result.title}
          </p>
          <p className="muted">{result.note}</p>
        </div>
        {saved ? (
          <div className={styles.actions}>
            <Button variant="outline" disabled={busy} onClick={undo}>{busy ? 'Undoing…' : 'Undo'}</Button>
            <Button disabled={busy} onClick={logMore}>Log more pulls</Button>
          </div>
        ) : (
          <Button disabled={busy || preview.problem !== null} onClick={save}>
            {busy ? 'Saving…'
              : preview.problem?.kind === 'mustHit' ? `Mark the ${pool.topRarity} first`
                : preview.problem ? 'Choose who you got' : `Save ${plural(draft.size, 'pull')}`}
          </Button>
        )}
      </footer>
    </main>
  );
}
