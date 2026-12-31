/** Nothing here touches the internet. */
import { createServer, type IncomingHttpHeaders, type RequestListener, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { gzipSync } from 'node:zlib';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { SyncedEvent } from '../../src/domain/types';
import { SourceError } from './checks';
import { download, MAX_BYTES } from './download';
import { goodReplies, NOW, read, serve } from './sampleReplies';
import { SOURCES } from './sources';
import { sync } from './sync';

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  for (const method of ['log', 'warn', 'error'] as const) vi.spyOn(console, method).mockImplementation(() => {});
});
afterAll(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

type Source = keyof ReturnType<typeof goodReplies>;
const events = (source: Source, data: unknown = goodReplies()[source]) => read(source, data) as SyncedEvent[];
const named = (source: Source, name: string) => events(source).find((row) => row.name === name)!;
const minute = (date: Date | null) => date?.toISOString().slice(0, 16);

describe('normal replies', () => {
  it('reads every source', async () => {
    expect(await sync(null, serve(goodReplies()))).toBe(0);
  });

  it('keeps only our own fields', () => {
    expect(named('ennead-hsr', 'Gift of Odyssey')).toEqual({
      gameId: 'hsr', kind: 'event', externalId: '305-1797908400', name: 'Gift of Odyssey',
      startsAt: new Date(1797908400_000), endsAt: new Date(1801364399_000),
    });
    expect(read('encore-wuwa', goodReplies()['encore-wuwa'])).toEqual([
      { gameId: 'wuwa', externalId: '1402', name: 'Yangyang', rarity: 4, element: 'Aero', weaponType: 'Sword' },
    ]);
  });

  it('moves Zenless times from Asia to Europe', () => {
    expect(minute(named('ennead-zzz', 'Deadly Assault').endsAt)).toBe('2027-01-01T02:59');
    expect(named('ennead-zzz', 'Threshold Simulation').endsAt).toBeNull();
  });

  it('leaves Star Rail times alone, because they are already Europe', () => {
    expect(minute(named('ennead-hsr', 'Militant Celestial').endsAt)).toBe('2027-02-08T03:00');
  });

  it('names a banner after its top items', () => {
    expect(events('ennead-hsr').find((row) => row.kind === 'banner')?.name).toBe('Robin • Summeretto');
    expect(events('ennead-zzz').find((row) => row.kind === 'banner')?.name).toBe('Sunbringer');
  });

  it('treats a Wuthering Waves launch as worldwide, but resets as local', () => {
    const [launch, reset] = events('sra-wuwa');
    expect(minute(launch!.startsAt)).toBe('2026-12-22T03:00');
    expect(minute(reset!.startsAt)).toBe('2027-01-21T03:00');
  });

  it('uses one time worldwide for NIKKE', () => {
    expect(minute(events('sra-nikke')[0]!.startsAt)).toBe('2026-12-31T20:00');
  });
});

describe('hostile replies', () => {
  const kindsAfter = (field: string, value: unknown) => {
    const data = goodReplies()['ennead-hsr'];
    Object.assign(data.events[0]!, { [field]: value });
    return events('ennead-hsr', data).map((row) => row.kind);
  };

  it.each([
    '<script>alert(1)</script>', '<img src=x onerror=alert(1)>', 'Free pulls at https://evil.example',
    'Claim at free-gems.xyz', 'www.evil.example', '免费.com', 'abc\u202egnp.exe', 'zero\u200bwidth', 'null\x00byte',
    '＜b＞', '', '   ', 'A'.repeat(500), null, 5, ['x'], { $ne: null },
  ])('drops the name %j', (name) => {
    expect(kindsAfter('name', name)).toEqual(['challenge', 'banner']);
  });

  it.each([
    ['start_time', -1], ['start_time', 1e30], ['start_time', '1797908400'], ['start_time', true], ['start_time', 1797908400.5],
    ['start_time', 1_500_000_000], ['end_time', 3_999_999_999],
    ['end_time', 1797908400], ['end_time', 1797908399], ['id', '1; DROP TABLE games'], ['id', '../users/x'], ['id', -5],
  ])('drops a row whose %s is %j', (field, value) => {
    expect(kindsAfter(field, value)).toEqual(['challenge', 'banner']);
  });

  it.each(['2026-12-22T11:00:00Z', '2026-12-22T11:00:00+08:00', '2027-02-31T11:00:00', '22/12/2026', 1797908400])(
    'drops an activity that starts at %j', (startTime) => {
      const data = goodReplies()['sra-wuwa'];
      Object.assign(data.activities[0]!, { startTime });
      expect(events('sra-wuwa', data)).toHaveLength(1);
    });

  it.each([null, [], 'x', 5, {}, { events: {} }, { events: Array(501).fill(null) }])('refuses the shape %#', (data) => {
    expect(() => read('ennead-hsr', data)).toThrow(SourceError);
  });

  it('refuses a reply that is mostly bad', () => {
    const data = { ...goodReplies()['ennead-hsr'], events: Array(5).fill({ name: '<b>' }) };
    expect(() => read('ennead-hsr', data)).toThrow('5 of 5 rows failed');
  });
});

describe('downloading', () => {
  let server: Server;
  let seen: { url?: string; headers: IncomingHttpHeaders }[] = [];
  let answer: RequestListener;
  let address: string;

  beforeAll(async () => {
    server = createServer((request, response) => {
      seen.push({ url: request.url, headers: request.headers });
      answer(request, response);
    });
    await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
    address = `http://127.0.0.1:${(server.address() as AddressInfo).port}/x`;
  });
  afterEach(() => { seen = []; });
  afterAll(() => { server.closeAllConnections(); server.close(); });

  const reply = (body: string | Buffer, headers = {}, status = 200): RequestListener => (_, response) =>
    response.writeHead(status, { 'Content-Type': 'application/json', ...headers }).end(body);

  it('reads a good reply, and gives nothing away', async () => {
    answer = reply('{"ok":true}', { 'Set-Cookie': 'track=1' });
    expect(await download(address)).toEqual({ ok: true });
    await download(address);
    for (const { headers } of seen) {
      expect(headers).toMatchObject({ 'accept-encoding': 'identity', 'user-agent': 'gacha-tracker-sync/1.0' });
      for (const header of ['cookie', 'authorization', 'referer', 'origin']) expect(headers).not.toHaveProperty(header);
    }
  });

  it('never follows a redirect', async () => {
    answer = reply('', { Location: '/elsewhere' }, 302);
    await expect(download(address)).rejects.toThrow('status 302');
    expect(seen.map((request) => request.url)).toEqual(['/x']);
  });

  it.each<[string, RequestListener, string]>([
    ['too big', reply(Buffer.alloc(MAX_BYTES + 1, ' ')), 'too big'],
    ['HTML', reply('{}', { 'Content-Type': 'text/html' }), 'not JSON'],
    ['compressed', reply(gzipSync('{}'), { 'Content-Encoding': 'gzip' }), 'compressed'],
    ['deeply nested', reply('['.repeat(200_000)), 'not valid JSON'],
    ['not JSON', reply('not json'), 'not valid JSON'],
    ['not UTF-8', reply(Buffer.from([0x22, 0xff, 0x22])), 'not valid JSON'],
    ['a server error', reply('{}', {}, 500), 'status 500'],
  ])('refuses a reply that is %s', async (_, listener, message) => {
    answer = listener;
    await expect(download(address)).rejects.toThrow(message);
  });

  it.each<[string, RequestListener]>([
    ['never starts', () => {}],
    ['drips forever', (_, response) => {
      response.writeHead(200, { 'Content-Type': 'application/json' });
      const drip = setInterval(() => response.write(' '), 20);
      response.on('close', () => clearInterval(drip));
    }],
  ])('cuts off a reply that %s', async (_, listener) => {
    answer = listener;
    await expect(download(address, fetch, 0.2)).rejects.toThrow('too slow');
  });
});

describe('the whole sync', () => {
  it('only calls the fixed addresses, over HTTPS', async () => {
    const get = vi.fn(serve(goodReplies()));
    await sync(null, get);
    const urls = get.mock.calls.map(([url]) => new URL(String(url)));
    expect(urls.map(String)).toEqual(SOURCES.map((source) => source.url));
    expect(urls.every((url) => url.protocol === 'https:' && !url.search && !url.username)).toBe(true);
    expect(new Set(urls.map((url) => url.host))).toEqual(
      new Set(['api.ennead.cc', 'starrailassistant.top', 'api-v2.encore.moe']));
    for (const [, options] of get.mock.calls) expect(options).toMatchObject({ redirect: 'manual', credentials: 'omit' });
  });

  it('carries on when one source is down or empty', async () => {
    const replies = goodReplies();
    replies['sra-nikke'].activities = [];
    const good = serve(replies);
    const failed = await sync(null, async (url, options) => {
      if (String(url).includes('encore')) throw new TypeError('fetch failed');
      return good(url, options);
    });
    expect(failed).toBe(2);
  });
});
