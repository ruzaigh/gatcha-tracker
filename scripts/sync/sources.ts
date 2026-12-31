/** Where the data comes from, and how each reply becomes our own rows. */
import { createHash } from 'node:crypto';
import type { EventKind, SyncedCharacter, SyncedEvent } from '../../src/domain/types';
import {
  CheckError, externalId, plainText, record, shortString, SourceError, unixTime, wholeNumber,
} from './checks';

export type Row = SyncedEvent | SyncedCharacter;

const MAX_ROWS = 500;
const HOUR = 3_600_000;
const THREE_YEARS = 3 * 365 * 24 * HOUR;

// Hours from UTC. Europe is 1, Asia 8, America -5.
const EUROPE = 1;
const ASIA = 8;
/** The server your players use. */
const PLAYER_SERVER = EUROPE;

// ---------- Times ----------

/**
 * Moves a server-clock time from the source's server to your players' server.
 * Resets happen at 04:00 on each server's own clock. Version updates go live
 * everywhere at once, at 11:00 in Asia, so those stay as they are.
 */
function toPlayerServer(utc: number, sourceServer: number): Date {
  const clock = new Date(utc + sourceServer * HOUR);
  const worldwide = sourceServer === ASIA && clock.getUTCHours() === 11 && clock.getUTCMinutes() === 0;
  return new Date(worldwide ? utc : clock.getTime() - PLAYER_SERVER * HOUR);
}

const fromUnix = (value: unknown, server: number) => toPlayerServer(unixTime(value) * 1000, server);

/** Reads "2026-12-22T11:00:00" as a clock with no time zone. Returns it as if it were UTC. */
function clockTime(value: unknown): number {
  const text = shortString(value, 40);
  if (/(Z|[+-]\d\d:?\d\d)$/i.test(text)) throw new CheckError('time zone format has changed');
  const match = /^(\d{4}-\d\d-\d\d)T(\d\d:\d\d:\d\d)$/.exec(text);
  const time = match ? Date.parse(`${text}Z`) : NaN;
  // Date.parse turns 31 February into 3 March, so check it comes back the same.
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 19) !== text) throw new CheckError('is not a date');
  return time;
}

// ---------- Rows ----------

function event(gameId: string, kind: EventKind, id: string, name: string, startsAt: Date, endsAt: Date | null): SyncedEvent {
  const now = Date.now();
  if (endsAt && endsAt <= startsAt) throw new CheckError('ends before it starts');
  if (Math.abs(startsAt.getTime() - now) > THREE_YEARS) throw new CheckError('start date is years away');
  if (endsAt && endsAt.getTime() - now > THREE_YEARS) throw new CheckError('end date is years away');
  return { gameId, kind, externalId: id, name, startsAt, endsAt };
}

/** An ID for sources that don't give one. The same input always gives the same ID. */
const stableId = (...parts: (string | number)[]) =>
  createHash('sha256').update(parts.join('|')).digest('hex').slice(0, 24);

function rowsOf(data: unknown, key: string): unknown[] {
  const rows = typeof data === 'object' && data !== null && !Array.isArray(data)
    ? (data as Record<string, unknown>)[key]
    : undefined;
  if (!Array.isArray(rows)) throw new SourceError(`'${key}' is missing or not a list`);
  if (rows.length > MAX_ROWS) throw new SourceError(`'${key}' has ${rows.length} rows, limit is ${MAX_ROWS}`);
  return rows;
}

/** Drops bad rows. If more than a quarter are bad, refuses the whole reply. */
function keepValid<T>(data: unknown, key: string, build: (row: Record<string, unknown>) => T): T[] {
  const rows = rowsOf(data, key);
  const good: T[] = [];
  for (const row of rows) {
    try {
      good.push(build(record(row)));
    } catch (error) {
      if (!(error instanceof CheckError)) throw error;
      console.warn(`  skipped a row in ${key}: ${error.message}`);
    }
  }
  const bad = rows.length - good.length;
  if (bad > Math.max(1, Math.floor(rows.length / 4))) {
    throw new SourceError(`${bad} of ${rows.length} rows failed the checks`);
  }
  return good;
}

interface Featured { name: string; top: boolean }

function featured(value: unknown): Featured[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 40) throw new CheckError('featured items are not a short list');
  return value.map((entry) => {
    const { name, rarity } = record(entry);
    const grade = Number.isInteger(rarity) ? String(rarity) : shortString(rarity, 4);
    return { name: plainText(name), top: grade === '5' || grade === 'S' };
  });
}

function bannerName(items: Featured[]): string {
  const top = items.filter((item) => item.top);
  const names = (top.length ? top : items).map((item) => item.name);
  if (!names.length) throw new CheckError('banner has nothing on it');
  return [...names.join(', ')].slice(0, 200).join('');
}

// ---------- Each source ----------

function readCalendar(
  gameId: string,
  server: number,
  buildBanner: (row: Record<string, unknown>) => { id: string; name: string },
) {
  const item = (kind: EventKind) => (row: Record<string, unknown>) => {
    // Challenges reuse one ID every cycle, so the start time is part of the key.
    const id = `${externalId(row.id)}-${unixTime(row.start_time)}`;
    const endsAt = row.end_time === undefined || row.end_time === null ? null : fromUnix(row.end_time, server);
    return event(gameId, kind, id, plainText(row.name), fromUnix(row.start_time, server), endsAt);
  };
  return (data: unknown): Row[] => [
    ...keepValid(data, 'events', item('event')),
    ...keepValid(data, 'challenges', item('challenge')),
    ...keepValid(data, 'banners', (row) => {
      const { id, name } = buildBanner(row);
      return event(gameId, 'banner', id, name, fromUnix(row.start_time, server), fromUnix(row.end_time, server));
    }),
  ];
}

const firstNonEmpty = (a: Featured[], b: Featured[]) => (a.length ? a : b);

const starRailBanner = (row: Record<string, unknown>) => ({
  id: String(externalId(row.id)),
  name: bannerName(firstNonEmpty(featured(row.characters), featured(row.light_cones))),
});

function zenlessBanner(row: Record<string, unknown>) {
  const type = shortString(row.banner_type, 60, /^[A-Z_]+$/);
  shortString(row.version, 20, /^[\d.~]+$/);
  const name = bannerName(firstNonEmpty(featured(row.agents), featured(row.w_engines)));
  return { id: stableId(type, unixTime(row.start_time), name), name };
}

/** `sameEverywhere`: NIKKE resets at one moment worldwide. Both lists use Asia's clock. */
const readActivities = (gameId: string, sameEverywhere: boolean) => (data: unknown): Row[] =>
  keepValid(data, 'activities', (row) => {
    const name = plainText(row.name);
    const kind = row.kind === undefined ? '' : shortString(row.kind, 60);
    const move = (value: unknown) => {
      const utc = clockTime(value) - ASIA * HOUR;
      return sameEverywhere ? new Date(utc) : toPlayerServer(utc, ASIA);
    };
    return event(
      gameId, kind.toLowerCase().includes('challenge') ? 'challenge' : 'event',
      stableId(name, String(row.startTime)), name, move(row.startTime), move(row.endTime),
    );
  });

const readWuwaCharacters = (data: unknown): Row[] =>
  keepValid(data, 'roleList', (row) => ({
    gameId: 'wuwa',
    externalId: String(externalId(row.Id)),
    name: plainText(row.Name),
    rarity: wholeNumber(row.QualityId, 1, 6),
    element: plainText(record(row.Element).Name),
    weaponType: plainText(record(row.WeaponType).Name),
  }));

export interface Source {
  name: string;
  url: string;
  read: (data: unknown) => Row[];
}

/** The only addresses the sync can call. */
export const SOURCES: readonly Source[] = [
  { name: 'ennead-hsr', url: 'https://api.ennead.cc/mihoyo/starrail/calendar', read: readCalendar('hsr', EUROPE, starRailBanner) },
  { name: 'ennead-zzz', url: 'https://api.ennead.cc/mihoyo/zenless/calendar', read: readCalendar('zzz', ASIA, zenlessBanner) },
  { name: 'sra-wuwa', url: 'https://starrailassistant.top/api/v1/activity/ww-en-US.json', read: readActivities('wuwa', false) },
  { name: 'sra-nikke', url: 'https://starrailassistant.top/api/v1/activity/nikke.json', read: readActivities('nikke', true) },
  { name: 'encore-wuwa', url: 'https://api-v2.encore.moe/api/en/character', read: readWuwaCharacters },
];
