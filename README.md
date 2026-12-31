# Gacha Tracker

Tracks pity, pulls, characters, stamina and events for Honkai: Star Rail, Zenless Zone Zero, Wuthering Waves and NIKKE. React, TypeScript and Firebase, on the free Spark plan.

**Working now:** sign in, invite codes, Log pulls, Overview, the daily game data sync, and security rules for all player data.
**Next:** Stamina, Timeline, Banners, Collection, History, Admin.

## Run it

You need [Node 24](https://nodejs.org) (24.12 or newer) and [Java 25](https://adoptium.net) or newer for the Firebase emulators. You don't need a Firebase project.

```sh
npm install
npm run dev
```

Open http://127.0.0.1:5173. The emulator UI is at http://127.0.0.1:4000. Ctrl+C stops everything, and each start begins with fresh sample data.

| | |
|---|---|
| Player | `player@example.com` / `password123` |
| Admin | `admin@example.com` / `password123` |
| Invite code, for trying Register | `sample-invite-code-for-emulator` |

Item names are real. Banner dates and starting pity are made up.

## Test it

Stop `npm run dev` first, because the tests use the same ports.

```sh
npm test                          # types, lint, unit, rules and data layer
npx playwright install chromium   # once
npm run test:e2e                  # the app in a phone-sized browser
```

## Where things are

```
src/domain/    Pity rules and types. No React, no Firebase.
src/data/      The only code that touches Firebase. Lint enforces it.
src/session/   Who is signed in
src/screens/   One file or folder per screen
src/ui/        Shared components and hooks
scripts/       Pity numbers, sample data, admin commands
scripts/sync/  The daily sync and its safety checks
firestore.rules
```

## React, coming from Angular

| Here | Closest Angular idea |
|---|---|
| `SessionProvider` (context) | A root service holding a signal |
| `useState`, and plain variables worked out from it | `signal()` and `computed()`. The whole function re-runs on each change, so derived values need no wrapper |
| `useEffect` returning a function | `ngOnInit` with `ngOnDestroy` |
| `App.tsx` choosing routes by session | Route guards |
| `useLoad` | A resolver with `switchMap` |
| `*.module.css` | Component-scoped styles |

There is no state library. Each screen's state lives in that screen.

## Data model

| Path | Holds |
|---|---|
| `users/{uid}` | `displayName` |
| `…/pulls/{id}` | game, pool, banner, size, hits, `before` (for undo), `after`, `pulledAt` |
| `…/pity/{gameId_poolKey}` | `count`, `guaranteed`, `lastPullId` |
| `…/collection/{itemId}` | name, copies, level, notes |
| `…/stamina/{gameId}`, `…/cleared/{eventId}` | Rules are ready, screens aren't |
| `members/{uid}` | Created with the invite code |
| `games/{gameId}` | Name and a `pools` map |
| `games/{gameId}/items`, `…/banners` | Items, and banners with their featured items |
| `syncedEvents`, `syncedCharacters` | Rows from the sync, with `approved` and `locked` |

Changes from the brief, and why:

- **Pools are a map inside the game document**, so all four games cost 4 reads instead of 16. Rules can't check every entry of a map, so nobody can edit pools from the app, admins included. Change `scripts/gameData.ts` and run `upload-games`.
- **Banners carry their featured items' names**, and hits carry the item's name, so neither needs extra reads.
- **Pity has `lastPullId`**, which tells undo which pull is the latest and stops a retried save from counting twice.
- **Pools have `resetsOnTop`**, because NIKKE has no pity. Its 200 tickets keep counting through SSRs.

A batch can hold at most 6 top-rarity hits. Security rules have no loops and a limit of 1,000 expressions, and that's what fits.

## Pity numbers

They're in `scripts/gameData.ts` with sources. None of the games publish soft pity, so those are community figures. ZZZ's W-Engine (65) and Bangboo (65) values are the least certain.

## Daily sync

Brings in events, banners and Wuthering Waves characters from fan-run sites. Nothing shows in the app until an admin approves it. Times are for the Europe server; change `PLAYER_SERVER` in `scripts/sync/sources.ts` for another one.

```sh
npm run sync -- --dry-run    # shows the rows, saves nothing, needs no key
```

**Do a dry run first.** The sync is tested against copies of each site's replies, not the live sites.

To run it every day:

1. In Google Cloud, make a separate service account for the sync with only the **Cloud Datastore User** role. Don't reuse the admin key. This one can't change sign-ins or admins, but it can write anywhere in Firestore, because Google has no per-collection roles.
2. Create a JSON key for it. In GitHub, go to Settings > Secrets and variables > Actions, and add the whole file as `SYNC_SERVICE_ACCOUNT`. Then delete the file.
3. Merge to the default branch, because GitHub only runs schedules from there. **Actions > Sync game data > Run workflow** starts it by hand, as a dry run unless you untick the box.

## Put it online

1. Create a Firebase project. Turn on Firestore, and Email and Google sign-in.
2. Copy the first part of `.env.example` to `.env.production.local` and fill it in.
3. Download a service account key, keep it **outside this folder**, and put its path in `.env.admin.local`.
4. Run:

```sh
npx firebase login
npx firebase use --add
npm run deploy
npm run admin -- upload-games
npm run admin -- new-invite
npm run admin -- grant-admin you@example.com   # after you've registered
```
