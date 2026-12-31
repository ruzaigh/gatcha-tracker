/** Copies of the shape each source replies with, for tests. */
import { SOURCES } from './sources';

export const NOW = new Date('2026-12-31T12:00:00Z');

const starRail = {
  events: [{ id: 305, name: 'Gift of Odyssey', image_url: 'https://bad.example/x.png', start_time: 1797908400, end_time: 1801364399 }],
  banners: [{
    id: 107, name: '', version: '4.8', light_cones: [],
    characters: [{ id: 1512, name: 'Robin • Summeretto', rarity: 5 }, { id: 1105, name: 'Natasha', rarity: 4 }],
    start_time: 1797991200, end_time: 1799837940,
  }],
  challenges: [{ id: 3023, name: 'Militant Celestial', start_time: 1798426800, end_time: 1802055600 }],
};
const zenless = {
  events: [],
  banners: [{
    banner_type: 'GACHA_TYPE_CHARACTER_UP', version: '3.4',
    agents: [{ id: 1601, name: 'Sunbringer', rarity: 'S' }, { id: 1, name: 'Ben', rarity: 'A' }],
    start_time: 1796173200, end_time: 1799737199,
  }],
  challenges: [
    { id: 1, name: 'Deadly Assault', start_time: 1797537600, end_time: 1798747199 },
    { id: 2, name: 'Threshold Simulation', start_time: 1770235200, end_time: null },
  ],
};
const wuwa = {
  activities: [
    { name: 'New Federation: An Invitation', kind: 'Story Event', startTime: '2026-12-22T11:00:00', endTime: '2027-02-01T11:59:59' },
    { name: 'Beyond the Waves: Sierra Buffalo', kind: '', startTime: '2027-01-21T04:00:00', endTime: '2027-02-01T03:59:59' },
  ],
};
const nikke = {
  activities: [{ name: '新年FULL BURST DAY活动', kind: '双倍活动', startTime: '2027-01-01T04:00:00', endTime: '2027-01-08T03:59:59' }],
};
const wuwaCharacters = {
  roleList: [{ Id: 1402, Name: 'Yangyang', QualityId: 4, Element: { Id: 4, Name: 'Aero' }, WeaponType: { Id: 2, Name: 'Sword' } }],
};

/** A fresh copy each time, so a test can break one. */
export const goodReplies = () => structuredClone({
  'ennead-hsr': starRail, 'ennead-zzz': zenless, 'sra-wuwa': wuwa, 'sra-nikke': nikke, 'encore-wuwa': wuwaCharacters,
});
type Replies = ReturnType<typeof goodReplies>;

export const read = (source: keyof Replies, data: unknown) => SOURCES.find((s) => s.name === source)!.read(data);

/** Stands in for fetch, and answers each address in SOURCES with its reply. */
export function serve(replies: Replies): typeof fetch {
  return async (url) => {
    const source = SOURCES.find((s) => s.url === url)!;
    return Response.json(replies[source.name as keyof Replies]);
  };
}
