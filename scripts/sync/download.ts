import { SourceError } from './checks';

export const MAX_BYTES = 2_000_000;
const MAX_SECONDS = 20;

/**
 * Downloads JSON from an address in SOURCES. Sends no cookies, keys or player data,
 * never follows a redirect, and stops at the size and time limits.
 */
export async function download(url: string, get: typeof fetch = fetch, maxSeconds = MAX_SECONDS): Promise<unknown> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(new SourceError('reply is too slow')), maxSeconds * 1000);
  try {
    const reply = await get(url, {
      redirect: 'manual',
      credentials: 'omit',
      signal: stop.signal,
      headers: { 'User-Agent': 'gacha-tracker-sync/1.0', Accept: 'application/json', 'Accept-Encoding': 'identity' },
    });
    if (reply.status !== 200) throw new SourceError(`status ${reply.status}`); // Redirects land here too.
    if (!reply.headers.get('content-type')?.toLowerCase().includes('json')) throw new SourceError('reply is not JSON');
    if ((reply.headers.get('content-encoding') ?? 'identity').toLowerCase() !== 'identity') {
      throw new SourceError('reply is compressed, which we did not ask for');
    }
    return parse(await readBody(reply));
  } finally {
    clearTimeout(timer);
    stop.abort(); // Closes the connection if we gave up part way.
  }
}

async function readBody(reply: Response): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of reply.body ?? []) {
    size += chunk.byteLength;
    if (size > MAX_BYTES) throw new SourceError('reply is too big');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function parse(body: Uint8Array): unknown {
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body));
  } catch {
    throw new SourceError('reply is not valid JSON');
  }
}
