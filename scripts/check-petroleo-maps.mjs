import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PROFILES } from '../public/jogos/petroleo/modules/config.js';
import { generateTerrain, validateTerrain } from '../public/jogos/petroleo/modules/terrain.js';
import { createGame, createProgress } from '../public/jogos/petroleo/modules/simulation.js';
import { encodeSave } from '../public/jogos/petroleo/modules/persistence.js';
import { REGIONS } from '../public/jogos/petroleo/enterprise/config.js';
import { generateField } from '../public/jogos/petroleo/enterprise/exploration.js';
import { createCampaign, seasonPlots } from '../public/jogos/petroleo/enterprise/campaign.js';
import { encode as encodeCampaign } from '../public/jogos/petroleo/enterprise/persistence.js';
import { SLOTS, ACTIVE_SLOT } from '../public/jogos/petroleo/enterprise/storage.js';
import {
  SHOWCASE_SEED, QUICK_SAVE_KEY, quickMaps, campaignMaps, regionProgress,
  readQuick, readCampaign, cardHref, cardAction,
} from '../public/jogos/mapas.js';

const suites = [];
const test = (name, fn) => { fn(); suites.push(name); console.log(`PASS ${name}`); };
const storageShim = entries => {
  const map = new Map(Object.entries(entries));
  return { getItem: key => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)) };
};
const states = cards => cards.map(card => card.state);

test('showcase seed generates valid terrains and full fields for all 8 maps', () => {
  for (let profile = 0; profile < PROFILES.length; profile++) {
    assert.ok(validateTerrain(generateTerrain(SHOWCASE_SEED, profile)), `terrain ${profile}`);
  }
  for (let region = 0; region < REGIONS.length; region++) {
    const field = generateField(SHOWCASE_SEED, region);
    assert.equal(field.pockets.filter(p => p.kind === 'oil').length, REGIONS[region].count, `field ${region}`);
  }
});

test('cards come from the game configs, not a duplicated list', () => {
  const quick = quickMaps(null);
  const campaign = campaignMaps(null);
  assert.equal(quick.length + campaign.length, 8);
  assert.deepEqual(quick.map(c => c.name), PROFILES.map(p => p.name));
  assert.deepEqual(quick.map(c => c.goal), PROFILES.map(p => p.goal));
  assert.deepEqual(quick.map(c => c.description), PROFILES.map(p => p.novelty));
  assert.deepEqual(campaign.map(c => c.name), REGIONS.map(r => r.name));
  assert.deepEqual(campaign.map(c => c.goal), REGIONS.map(r => r.goal));
  assert.deepEqual(campaign.map(c => c.description), REGIONS.map(r => r.tip));
  assert.ok(quick[2].features.some(f => f.includes('rocha')), 'Serra shows the rock feature from config');
  assert.ok(campaign[4].features.some(f => f.includes('Gelo')), 'Fronteira shows the ice feature from config');
});

test('no save: only the first quick concession and first campaign region are open', () => {
  assert.deepEqual(states(quickMaps(null)), ['desbloqueado', 'bloqueado', 'bloqueado']);
  assert.deepEqual(states(campaignMaps(null)), ['desbloqueado', 'bloqueado', 'bloqueado', 'bloqueado', 'bloqueado']);
  assert.ok(quickMaps(null)[1].requirement.includes(PROFILES[0].name));
  assert.ok(campaignMaps(null)[1].requirement.includes('temporada 3'));
  assert.ok(campaignMaps(null)[4].requirement.includes('temporada 9'));
});

test('quick states follow progress.unlocked/completed and a saved in-progress game', () => {
  const progress = { ...createProgress(), unlocked: 1, completed: [true, false, false] };
  assert.deepEqual(states(quickMaps(progress)), ['concluido', 'desbloqueado', 'bloqueado']);
  assert.deepEqual(states(quickMaps(progress, 1)), ['concluido', 'em-progresso', 'bloqueado']);
  const done = { ...createProgress(), unlocked: 2, completed: [true, true, true] };
  assert.deepEqual(states(quickMaps(done)), ['concluido', 'concluido', 'concluido']);
});

test('campaign states follow the current region and the finished flag', () => {
  assert.deepEqual(states(campaignMaps({ season: 0, region: 0, finished: false })),
    ['em-progresso', 'bloqueado', 'bloqueado', 'bloqueado', 'bloqueado']);
  assert.deepEqual(states(campaignMaps({ season: 4, region: 2, finished: false })),
    ['concluido', 'concluido', 'em-progresso', 'bloqueado', 'bloqueado']);
  assert.deepEqual(states(campaignMaps({ season: 10, region: 4, finished: true })),
    ['concluido', 'concluido', 'concluido', 'concluido', 'concluido']);
});

test('readQuick reads a real v2 save (progress + in-progress profile) and ignores corrupt data', () => {
  const progress = { ...createProgress(), unlocked: 1, completed: [true, false, false] };
  const game = createGame({ seed: 42, profile: 1, mode: 'quick', research: progress.research });
  const storage = storageShim({ [QUICK_SAVE_KEY]: encodeSave(game, progress, { sound: false, music: true }) });
  const read = readQuick(storage);
  assert.equal(read.progress.unlocked, 1);
  assert.equal(read.activeProfile, 1);
  assert.deepEqual(states(quickMaps(read.progress, read.activeProfile)), ['concluido', 'em-progresso', 'bloqueado']);
  assert.deepEqual(readQuick(storageShim({ [QUICK_SAVE_KEY]: '{corrupt' })), { progress: null, activeProfile: null });
  assert.deepEqual(readQuick(storageShim({})), { progress: null, activeProfile: null });
});

test('readCampaign reads the active v3 slot and returns null without a valid save', () => {
  const campaign = createCampaign(123);
  const storage = storageShim({ [SLOTS[0]]: encodeCampaign(campaign, null) });
  const read = readCampaign(storage);
  assert.equal(read.season, 0); assert.equal(read.region, 0);
  assert.equal(campaignMaps(read)[0].state, 'em-progresso');
  const slot2 = storageShim({ [ACTIVE_SLOT]: '1', [SLOTS[1]]: encodeCampaign(campaign, null), [SLOTS[0]]: '{corrupt' });
  assert.equal(readCampaign(slot2).season, 0, 'active slot wins over a corrupt slot 1');
  assert.equal(readCampaign(storageShim({})), null);
  assert.equal(readCampaign(storageShim({ [SLOTS[0]]: '{corrupt' })), null);
});

const histEntry = (season, region, profit) => ({ season, region, seed: 1000 + season, profit, medals: 2, spilled: 0, sold: 500, bonus: 50 });
function campaignWithHistory(entries, overrides = {}) {
  const campaign = createCampaign(123);
  campaign.season = overrides.season ?? entries.length;
  campaign.region = overrides.region ?? (entries.length ? entries[entries.length - 1].region : 0);
  campaign.finished = overrides.finished ?? false;
  campaign.plots = seasonPlots(123, campaign.season);
  campaign.history = entries;
  return campaign;
}

test('region progress derives from the real campaign history (Phase 7)', () => {
  assert.deepEqual(regionProgress(null).map(p => p.played), [0, 0, 0, 0, 0], 'no save: nothing played');
  assert.ok(regionProgress(null).every(p => p.bestProfit === null && p.total === 2), 'no save: no best result, 2 seasons per region');
  const campaign = campaignWithHistory([histEntry(0, 0, 500), histEntry(1, 0, -100), histEntry(2, 1, 700)]);
  const progress = regionProgress(campaign);
  assert.deepEqual(progress[0], { played: 2, total: 2, bestProfit: 500 }, 'best result is the max profit, not the last');
  assert.deepEqual(progress[1], { played: 1, total: 2, bestProfit: 700 });
  assert.deepEqual(progress[4], { played: 0, total: 2, bestProfit: null });
  const cards = campaignMaps(campaign);
  assert.equal(cards[0].progress.played, 2);
  assert.equal(cards[1].progress.bestProfit, 700);
  assert.equal(cards[3].progress.played, 0);
});

test('region progress reads a real encoded v3 save through readCampaign (Phase 7)', () => {
  const entries = Array.from({ length: 10 }, (_, i) => histEntry(i, Math.floor(i / 2), 100 * (i + 1)));
  const campaign = campaignWithHistory(entries, { season: 10, region: 4, finished: true });
  const storage = storageShim({ [SLOTS[0]]: encodeCampaign(campaign, null) });
  const read = readCampaign(storage);
  const progress = regionProgress(read);
  assert.ok(progress.every(p => p.played === 2), 'finished campaign: both seasons in every region');
  assert.equal(progress[4].bestProfit, 1000);
  assert.ok(campaignMaps(read).every(card => card.progress.played === 2));
  assert.ok(campaignMaps(null).every(card => card.progress.played === 0), 'no save keeps the Phase 6 behavior');
});

test('card links carry the Phase 5 entry parameter plus direct play; blocked cards have no link', () => {
  const quick = quickMaps({ ...createProgress(), unlocked: 1, completed: [true, false, false] });
  assert.equal(cardHref('/', quick[0]), '/jogos/petroleo/?perfil=0&jogar=1');
  assert.equal(cardHref('/', quick[1]), '/jogos/petroleo/?perfil=1&jogar=1');
  assert.equal(cardHref('/', quick[2]), null);
  assert.equal(cardHref('/console-do-jeff/', quick[1]), '/console-do-jeff/jogos/petroleo/?perfil=1&jogar=1');
  const campaign = campaignMaps({ season: 4, region: 2, finished: false });
  assert.equal(cardHref('/', campaign[2]), '/jogos/petroleo/campanha/?regiao=2');
  assert.equal(cardHref('/', campaign[4]), null);
  for (const card of [...quick, ...campaign]) if (cardHref('/', card)) assert.ok(cardAction(card).length > 3);
});

test('game pages read the entry parameter with the documented guards', () => {
  const quick = readFileSync('public/jogos/petroleo/game.js', 'utf8');
  assert.ok(quick.includes('parseEntryParams(location.search)') && quick.includes('entryParams.profile <= progress.unlocked'), 'quick ?perfil= must be clamped to unlocked progress');
  assert.ok(quick.includes("decideEntry({ search: location.search, game })"), 'quick ?jogar=1 entry decision must run at boot');
  const entry = readFileSync('public/jogos/petroleo/modules/entry.js', 'utf8');
  assert.ok(entry.includes("params.get('perfil')") && entry.includes("params.get('jogar')"), 'entry module must read ?perfil= and ?jogar=');
  const campaign = readFileSync('public/jogos/petroleo/enterprise/app.js', 'utf8');
  assert.ok(campaign.includes("get('regiao')") && campaign.includes('requestedRegion'), 'campaign ?regiao= must be read at startup');
  const hub = readFileSync('src/pages/jogos/index.astro', 'utf8');
  assert.ok(hub.includes('/mapas/'), 'hub must link the maps screen');
  const mapsPage = readFileSync('src/pages/jogos/mapas.astro', 'utf8');
  assert.ok(mapsPage.includes('/jogos/mapas.js') && mapsPage.includes('id="quick-maps"') && mapsPage.includes('id="campaign-maps"'));
});

console.log(`\n${suites.length} map suites passed.`);
