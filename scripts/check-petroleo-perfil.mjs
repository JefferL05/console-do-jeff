import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createGame, createProgress } from '../public/jogos/petroleo/modules/simulation.js';
import { encodeSave, decodeSave } from '../public/jogos/petroleo/modules/persistence.js';
import { createCampaign, seasonPlots } from '../public/jogos/petroleo/enterprise/campaign.js';
import { encode as encodeCampaign } from '../public/jogos/petroleo/enterprise/persistence.js';
import { REGIONS } from '../public/jogos/petroleo/enterprise/config.js';
import { SLOTS, ACTIVE_SLOT } from '../public/jogos/petroleo/enterprise/storage.js';
import { createPlatform } from '../public/jogos/petroleo/modules/platform.js';
import {
  PROFILE_KEY, AVATARS, defaultProfile, sanitizeProfile, encodeProfile, decodeProfile,
  readProfile, writeProfile, readSaves, aggregateSaves, XP_RULES, xpBreakdown, levelFor,
  ACHIEVEMENTS, evaluateAchievements,
  campaignHistoryEntries, campaignOutcome, campaignDetail, readCampaignSection,
} from '../public/jogos/perfil.js';
import {
  QUICK_SAVE_KEY, LANGUAGE_KEY, REDUCED_MOTION_KEY,
  readQuickSettings, writeQuickSettings, readLanguage, writeLanguage,
  readReducedMotion, writeReducedMotion,
} from '../public/jogos/configuracoes.js';

const suites = [];
const test = (name, fn) => { fn(); suites.push(name); console.log(`PASS ${name}`); };
const storageShim = entries => {
  const map = new Map(Object.entries(entries));
  return {
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: key => map.delete(key),
    has: key => map.has(key),
  };
};

// --- Fixtures com saves reais ---------------------------------------------------
// Partida rápida encerrada e válida: extraiu 100, vendeu 80, guardou 20.
function endedQuickGame(research) {
  const game = createGame({ seed: 42, profile: 0, mode: 'quick', research });
  game.pockets[0].amount -= 100;
  game.extracted = 100; game.sold = 80; game.storage = 20;
  game.revenue = 400; game.cash = 1900;
  game.time = 0; game.ended = true;
  return game;
}
const quickProgress = { ...createProgress(), unlocked: 2, completed: [true, true, false], best: 3200, credits: 5 };
const quickRaw = encodeSave(endedQuickGame(quickProgress.research), quickProgress, { sound: false, music: true });

function historyEntry(season, overrides = {}) {
  return { season, region: Math.floor(season / 2), seed: 1000 + season, profit: 300, medals: 2, spilled: 0, sold: 900, bonus: 50, ...overrides };
}
function inProgressCampaign() {
  const campaign = createCampaign(123);
  campaign.season = 2; campaign.region = 1;
  campaign.plots = seasonPlots(123, 2);
  campaign.history = [
    historyEntry(0, { seed: 111, profit: 500, medals: 2, sold: 800, bonus: 100 }),
    historyEntry(1, { seed: 222, profit: -100, medals: 1, spilled: 5, sold: 600, bonus: 0 }),
  ];
  return campaign;
}
function finishedWonCampaign() {
  const campaign = createCampaign(777);
  campaign.season = 10; campaign.region = 4; campaign.finished = true;
  campaign.plots = seasonPlots(777, 10);
  campaign.history = Array.from({ length: 10 }, (_, i) => historyEntry(i));
  campaign.shares = 30; campaign.debt = 0; campaign.cash = 25000;
  campaign.tech = { ...campaign.tech, survey: 2, drill: 2, cargo: 1 };
  return campaign;
}
const storage = storageShim({
  [QUICK_SAVE_KEY]: quickRaw,
  [SLOTS[0]]: encodeCampaign(inProgressCampaign(), null),
  [SLOTS[2]]: encodeCampaign(finishedWonCampaign(), null),
});

// --- Perfil: envelope -------------------------------------------------------------
test('profile envelope roundtrips and sanitizes name/avatar', () => {
  const profile = { name: '  Jeff do Petróleo  ', avatar: 'estrela' };
  assert.deepEqual(decodeProfile(encodeProfile(profile)), { name: 'Jeff do Petróleo', avatar: 'estrela' });
  assert.equal(sanitizeProfile({ name: 'x'.repeat(40), avatar: 'estrela' }).name.length, 24);
  assert.equal(sanitizeProfile({ name: 'A', avatar: 'inexistente' }).avatar, 'diamante');
  assert.deepEqual(decodeProfile('{corrupt'), defaultProfile());
  assert.deepEqual(decodeProfile(JSON.stringify({ version: 99, name: 'A', avatar: 'sonda' })), defaultProfile());
  assert.deepEqual(decodeProfile(null), defaultProfile());
  assert.ok(AVATARS.length >= 6 && AVATARS.every(a => a.id && a.glyph && a.label));
});

test('profile reads and writes only its own key', () => {
  const shim = storageShim({ [QUICK_SAVE_KEY]: quickRaw });
  assert.deepEqual(readProfile(shim), defaultProfile());
  assert.equal(writeProfile(shim, { name: 'Jeff', avatar: 'torre' }), true);
  assert.deepEqual(readProfile(shim), { name: 'Jeff', avatar: 'torre' });
  assert.equal(shim.getItem(QUICK_SAVE_KEY), quickRaw, 'v2 save untouched');
  assert.equal(shim.getItem(PROFILE_KEY).includes('"version":1'), true);
});

// --- Agregação -----------------------------------------------------------------------
test('no saves: zeroed stats, level 1, no achievements', () => {
  const stats = aggregateSaves(null, []);
  assert.equal(stats.hasAnyProgress, false);
  assert.equal(stats.barrelsSold, 0);
  assert.equal(xpBreakdown(stats).total, 0);
  assert.equal(levelFor(0).level, 1);
  assert.ok(evaluateAchievements(stats).every(a => !a.unlocked));
});

test('aggregation reads real v2/v3 saves across all campaign slots', () => {
  const { quick, campaigns } = readSaves(storage);
  assert.ok(quick && campaigns.length === 2, 'quick save + two campaign slots');
  const stats = aggregateSaves(quick, campaigns);
  assert.equal(stats.quickCompleted, 2);
  assert.equal(stats.quickAllCompleted, false);
  assert.equal(stats.quickBest, 3200);
  assert.equal(stats.quickBarrels, 80, 'sold from the saved ended quick game');
  assert.equal(stats.seasons, 12);
  assert.equal(stats.seasonMedals, 23);
  assert.equal(stats.profitableSeasons, 11);
  assert.equal(stats.campaignBarrels, 10400);
  assert.equal(stats.barrelsSold, 10480);
  assert.equal(stats.campaignsFinished, 1);
  assert.equal(stats.campaignsWon, 1);
  assert.equal(stats.wonWithoutDebt, true);
  assert.equal(stats.bestWealth, 25000);
  assert.equal(stats.maxShares, 30);
  assert.equal(stats.maxRegion, 4);
  assert.equal(stats.maxTechLevels, 5);
});

test('corrupt saves are ignored by readSaves and readProfile', () => {
  const corrupt = storageShim({ [QUICK_SAVE_KEY]: '{nope', [SLOTS[0]]: '{nope', [SLOTS[1]]: '42', [PROFILE_KEY]: '{nope' });
  const { quick, campaigns } = readSaves(corrupt);
  assert.equal(quick, null);
  assert.deepEqual(campaigns, []);
  assert.deepEqual(readProfile(corrupt), defaultProfile());
});

// --- Fase 7: detalhe da campanha no perfil ---------------------------------------------------
test('campaign detail exposes season, region and the real history fields (Phase 7)', () => {
  const { campaigns } = readSaves(storage);
  const detail = campaignDetail(campaigns[0]);
  assert.equal(detail.season, 2);
  assert.equal(detail.totalSeasons, 10);
  assert.equal(detail.region, 1);
  assert.equal(detail.regionName, REGIONS[1].name);
  assert.equal(detail.finished, false);
  assert.equal(detail.outcome, null);
  assert.equal(detail.history.length, 2);
  assert.deepEqual(detail.history[0], {
    season: 0, region: 0, regionName: REGIONS[0].name,
    profit: 500, medals: 2, goalsTotal: 3, sold: 800, bonus: 100,
  });
  assert.equal(detail.history[1].profit, -100);
  assert.equal(detail.history[1].sold, 600);
  assert.deepEqual(campaignHistoryEntries(null), []);
  assert.equal(campaignDetail(null), null);
  assert.equal(campaignOutcome(null), null);
});

test('finished campaign outcome comes from the official standings (Phase 7)', () => {
  const { campaigns } = readSaves(storage);
  const outcome = campaignOutcome(campaigns.find(c => c.finished));
  assert.equal(outcome.won, true);
  assert.equal(outcome.position, 1);
  assert.equal(outcome.total, 4, 'player + three rivals');
  assert.equal(outcome.shares, 30);
  assert.equal(outcome.wealth, 25000);
  assert.equal(campaignOutcome(campaigns.find(c => !c.finished)), null, 'no outcome before the campaign ends');
});

test('readCampaignSection identifies the active slot and summarizes the others (Phase 7)', () => {
  const section = readCampaignSection(storage);
  assert.equal(section.activeSlot, 0, 'no ACTIVE_SLOT key: slot 1 is active');
  assert.equal(section.active.finished, false);
  assert.equal(section.active.history.length, 2);
  assert.equal(section.others.length, 1);
  assert.equal(section.others[0].slot, 2);
  assert.equal(section.others[0].detail.outcome.position, 1);
  const flipped = storageShim({
    [ACTIVE_SLOT]: '2',
    [SLOTS[0]]: encodeCampaign(inProgressCampaign(), null),
    [SLOTS[2]]: encodeCampaign(finishedWonCampaign(), null),
  });
  const flippedSection = readCampaignSection(flipped);
  assert.equal(flippedSection.activeSlot, 2);
  assert.equal(flippedSection.active.outcome.won, true);
  assert.equal(flippedSection.others.length, 1);
  assert.equal(flippedSection.others[0].slot, 0);
  assert.deepEqual(readCampaignSection(storageShim({})), { activeSlot: 0, active: null, others: [] });
  const corrupt = readCampaignSection(storageShim({ [SLOTS[1]]: '{nope' }));
  assert.equal(corrupt.active, null);
  assert.deepEqual(corrupt.others, [], 'corrupt slots are skipped, never summarized');
});

test('profile page renders the campaign section with the season/mission naming (Phase 7)', () => {
  const module = readFileSync('public/jogos/perfil.js', 'utf8');
  assert.ok(module.includes('buildCampaignSection') && module.includes('temporadas (missões da campanha)'), 'campaign section heading uses the standardized naming');
  assert.ok(module.includes('readCampaignSection'), 'profile reads the campaign slots through the Phase 7 reader');
});

test('profile page wraps the stat cards in a titled stats section (corrected preview)', () => {
  const module = readFileSync('public/jogos/perfil.js', 'utf8');
  assert.ok(module.includes("el('section', 'stats-section')"), 'stats grid lives inside a stats-section');
  assert.ok(module.includes("el('h2', 'section-title', 'Estatísticas')"), 'stats section has the Estatísticas heading');
  assert.ok(module.includes('statsSection.append(grid)'), 'grid is appended to the stats section, not the root');
  const page = readFileSync('src/pages/jogos/perfil.astro', 'utf8');
  for (const marker of ['.campaign-section, .stats-section', '.xp-bar::-webkit-progress-value', '.xp-bar::-moz-progress-bar', '.play:active', 'font-variant-numeric: tabular-nums']) {
    assert.ok(page.includes(marker), `perfil.astro missing corrected-preview style: ${marker}`);
  }
  const headRule = page.match(/\.profile-head \{[^}]*\}/s)?.[0] ?? '';
  assert.ok(headRule.includes('border-radius: 18px') && headRule.includes('padding: 16px'), 'profile head renders as a card');
});

// --- XP e nível -------------------------------------------------------------------------
test('XP follows the documented table and levels derive from thresholds', () => {
  const { quick, campaigns } = readSaves(storage);
  const stats = aggregateSaves(quick, campaigns);
  const xp = xpBreakdown(stats);
  const byId = Object.fromEntries(xp.parts.map(p => [p.id, p.xp]));
  assert.equal(byId.quickCompleted, 200);
  assert.equal(byId.seasons, 720);
  assert.equal(byId.seasonMedals, 575);
  assert.equal(byId.campaignsFinished, 300);
  assert.equal(byId.campaignsWon, 500);
  assert.equal(byId.barrelsSold, 104);
  assert.equal(xp.total, 2399);
  assert.equal(XP_RULES.length, 6);
  const level = levelFor(xp.total);
  assert.equal(level.level, 8);
  assert.equal(level.nextFloor, 2500);
  assert.ok(level.progress > 0 && level.progress < 1);
  assert.equal(levelFor(0).level, 1);
  assert.equal(levelFor(100).level, 2);
  assert.equal(levelFor(99999).nextFloor, null, 'above the table: no next floor');
});

// --- Conquistas ------------------------------------------------------------------------------
test('achievements evaluate from the aggregates with honest progress', () => {
  const { quick, campaigns } = readSaves(storage);
  const stats = aggregateSaves(quick, campaigns);
  const evaluated = Object.fromEntries(evaluateAchievements(stats).map(a => [a.id, a]));
  assert.ok(ACHIEVEMENTS.length >= 15 && ACHIEVEMENTS.length <= 20);
  assert.equal(evaluated['primeira-conclusao'].unlocked, true);
  assert.equal(evaluated['todas-concessoes'].unlocked, false);
  assert.equal(evaluated['todas-concessoes'].value, 2);
  assert.equal(evaluated['todas-concessoes'].progress, 2 / 3);
  assert.equal(evaluated['capital-2500'].unlocked, true);
  assert.equal(evaluated['capital-5000'].unlocked, false);
  assert.equal(evaluated['dono-da-cidade'].unlocked, true);
  assert.equal(evaluated['sem-divida'].unlocked, true);
  assert.equal(evaluated['barris-10000'].unlocked, true);
  assert.equal(evaluated['medalhas-15'].unlocked, true);
  assert.equal(evaluated['todas-regioes'].unlocked, true);
  assert.equal(evaluated['pesquisador'].unlocked, true);
  assert.equal(evaluated['acionista'].unlocked, true);
  assert.equal(evaluated['patrimonio-20000'].unlocked, true);
  assert.equal(evaluated['veterano'].unlocked, false);
  assert.equal(evaluated['veterano'].value, 12);
});

// --- Configurações: chaves atuais --------------------------------------------------------------
test('quick sound/music write preserves game and progress inside the v2 envelope', () => {
  const shim = storageShim({ [QUICK_SAVE_KEY]: quickRaw });
  assert.deepEqual(readQuickSettings(shim), { sound: false, music: true });
  assert.equal(writeQuickSettings(shim, { sound: true, music: false }), true);
  const saved = decodeSave(shim.getItem(QUICK_SAVE_KEY));
  assert.equal(saved.invalid, false);
  assert.deepEqual(saved.settings, { sound: true, music: false });
  assert.equal(saved.progress.credits, 5, 'progress preserved');
  assert.equal(saved.progress.best, 3200, 'best preserved');
  assert.equal(saved.game.seed, 42, 'saved game preserved');
  assert.deepEqual(readQuickSettings(shim), { sound: true, music: false });
});

test('quick settings on an empty storage create a valid default v2 envelope', () => {
  const shim = storageShim({});
  assert.deepEqual(readQuickSettings(shim), { sound: false, music: true });
  assert.equal(writeQuickSettings(shim, { sound: true, music: true }), true);
  const saved = decodeSave(shim.getItem(QUICK_SAVE_KEY));
  assert.equal(saved.invalid, false);
  assert.equal(saved.game, null);
  assert.deepEqual(saved.settings, { sound: true, music: true });
});

test('language preference validates and roundtrips', () => {
  const shim = storageShim({});
  assert.equal(readLanguage(shim), 'pt-BR');
  assert.equal(writeLanguage(shim, 'fr'), false, 'unsupported language rejected');
  assert.equal(writeLanguage(shim, 'en'), true);
  assert.equal(readLanguage(shim), 'en');
  assert.equal(shim.getItem(LANGUAGE_KEY), 'en');
});

test('reduced-motion preference roundtrips and both renderers read the same key', () => {
  const shim = storageShim({});
  assert.equal(readReducedMotion(shim), false);
  assert.equal(writeReducedMotion(shim, true), true);
  assert.equal(shim.getItem(REDUCED_MOTION_KEY), 'true');
  assert.equal(readReducedMotion(shim), true);
  assert.equal(writeReducedMotion(shim, false), true);
  assert.equal(shim.has(REDUCED_MOTION_KEY), false, 'disabling removes the key');
  for (const file of ['public/jogos/petroleo/modules/renderer.js', 'public/jogos/petroleo/enterprise/renderer.js']) {
    assert.ok(readFileSync(file, 'utf8').includes(REDUCED_MOTION_KEY), `${file} must read the forced reduced-motion key`);
  }
  assert.ok(readFileSync('public/jogos/petroleo/modules/platform.js', 'utf8').includes(LANGUAGE_KEY), 'platform must read the language key outside the hosted env');
});

// --- Estrutura das telas ---------------------------------------------------------------------------
test('hub links the three new screens and the pages mount the web-only modules', () => {
  const hub = readFileSync('src/pages/jogos/index.astro', 'utf8');
  for (const item of ['/perfil/', '/conquistas/', '/configuracoes/']) assert.ok(hub.includes(item), `hub missing ${item}`);
  const profile = readFileSync('src/pages/jogos/perfil.astro', 'utf8');
  assert.ok(profile.includes('/jogos/perfil.js') && profile.includes('id="profile-root"'));
  const achievements = readFileSync('src/pages/jogos/conquistas.astro', 'utf8');
  assert.ok(achievements.includes('/jogos/perfil.js') && achievements.includes('id="achievements-root"'));
  const settings = readFileSync('src/pages/jogos/configuracoes.astro', 'utf8');
  assert.ok(settings.includes('/jogos/configuracoes.js') && settings.includes('id="settings-root"'));
  assert.ok(existsSync('public/jogos/perfil.js') && existsSync('public/jogos/configuracoes.js'), 'modules live outside petroleo/');
  assert.ok(!existsSync('public/jogos/petroleo/modules/profile.js'), 'no profile module inside the game bundle tree');
  const packager = readFileSync('scripts/package-petroleo.mjs', 'utf8');
  assert.ok(!packager.includes('perfil.js') && !packager.includes('configuracoes.js'), 'Playables packager must not pick up the web-only modules');
});

// Assíncrono: a preferência de idioma precisa chegar ao platform.language().
{
  const shim = storageShim({ [LANGUAGE_KEY]: 'en' });
  const platform = createPlatform({ storage: () => shim, doc: undefined, win: undefined });
  assert.equal(await platform.language(), 'en', 'platform reads the stored language outside the hosted env');
  const brPlatform = createPlatform({ storage: () => storageShim({}), doc: undefined, win: undefined });
  assert.equal(await brPlatform.language(), 'pt-BR', 'no preference: pt-BR default');
  suites.push('platform language reads the preference');
  console.log('PASS platform language reads the preference (non-hosted)');
}

console.log(`\n${suites.length} perfil/config suites passed.`);
