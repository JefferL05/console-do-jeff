// Suíte da HUD da tela inicial (hub): decisão JOGAR/CONTINUAR, status real
// dos saves e dados dos cards, exercitados com saves v2/v3 reais — os mesmos
// fixtures de espírito da suíte de perfil. Nada aqui escreve nos saves.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame, createProgress } from '../public/jogos/petroleo/modules/simulation.js';
import { encodeSave } from '../public/jogos/petroleo/modules/persistence.js';
import { createCampaign, seasonPlots } from '../public/jogos/petroleo/enterprise/campaign.js';
import { encode as encodeCampaign } from '../public/jogos/petroleo/enterprise/persistence.js';
import { REGIONS } from '../public/jogos/petroleo/enterprise/config.js';
import { SLOTS } from '../public/jogos/petroleo/enterprise/storage.js';
import { PROFILE_KEY, encodeProfile, ACHIEVEMENTS } from '../public/jogos/perfil.js';
import { QUICK_SAVE_KEY } from '../public/jogos/configuracoes.js';
import { hubState, hasSavedProfile } from '../public/jogos/hub.js';

const suites = [];
const test = (name, fn) => { fn(); suites.push(name); console.log(`PASS ${name}`); };
const storageShim = entries => {
  const map = new Map(Object.entries(entries));
  return {
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: key => map.delete(key),
  };
};

const progress = { ...createProgress(), unlocked: 2, completed: [true, true, false], best: 3200, credits: 5 };
function quickRaw({ ended = false, sound = false } = {}) {
  const game = createGame({ seed: 42, profile: 0, mode: 'quick', research: progress.research });
  if (ended) {
    game.pockets[0].amount -= 100;
    game.extracted = 100; game.sold = 80; game.storage = 20;
    game.revenue = 400; game.cash = 1900;
    game.time = 0; game.ended = true;
  }
  return encodeSave(game, progress, { sound, music: true });
}
function campaignRaw() {
  const campaign = createCampaign(123);
  campaign.season = 2; campaign.region = 1;
  campaign.plots = seasonPlots(123, 2);
  campaign.history = [0, 1].map(season => ({
    season, region: Math.floor(season / 2), seed: 1000 + season,
    profit: 300, medals: 2, spilled: 0, sold: 900, bonus: 50,
  }));
  return encodeCampaign(campaign, null);
}

test('no saves: honest initial HUD (JOGAR, no fake progress)', () => {
  const state = hubState(storageShim({}));
  assert.equal(state.primaryLabel, 'JOGAR');
  assert.equal(state.quickInProgress, false);
  assert.equal(state.status, 'Nenhuma partida salva neste aparelho');
  assert.equal(state.campaignCard, 'Dez temporadas · Cinco regiões');
  assert.equal(state.mapsTotal, 8);
  assert.equal(state.mapsUnlocked, 2, 'first concession + first region start unlocked');
  assert.equal(state.mapsCard, '2 de 8 terrenos desbloqueados');
  assert.equal(state.hasProfile, false);
  assert.equal(state.profileName, null);
  assert.equal(state.achievementsUnlocked, 0);
  assert.equal(state.achievementsTotal, ACHIEVEMENTS.length);
  assert.equal(state.achievementsCard, `0 de ${ACHIEVEMENTS.length} conquistas desbloqueadas`);
  assert.equal(state.soundEnabled, false, 'UI tap sound off until the player enables effects');
});

test('quick match in progress: primary button becomes CONTINUAR', () => {
  const state = hubState(storageShim({ [QUICK_SAVE_KEY]: quickRaw() }));
  assert.equal(state.quickInProgress, true);
  assert.equal(state.primaryLabel, 'CONTINUAR');
  assert.equal(state.status, 'Partida rápida em andamento neste aparelho');
  assert.match(state.primaryCaption, /Retome a partida rápida salva/);
});

test('ended quick save does not promise CONTINUAR', () => {
  const state = hubState(storageShim({ [QUICK_SAVE_KEY]: quickRaw({ ended: true }) }));
  assert.equal(state.quickInProgress, false);
  assert.equal(state.primaryLabel, 'JOGAR');
  assert.equal(state.status, 'Progresso salvo neste aparelho');
});

test('campaign only: JOGAR stays, status and card show the saved campaign', () => {
  const state = hubState(storageShim({ [SLOTS[0]]: campaignRaw() }));
  assert.equal(state.primaryLabel, 'JOGAR');
  assert.equal(state.status, 'Campanha salva neste aparelho');
  assert.equal(state.campaignCard, `Temporada 3 de 10 — ${REGIONS[1].name}`);
  assert.match(state.primaryCaption, /campanha continua no card/);
});

test('maps card counts real unlocks from both saves', () => {
  const state = hubState(storageShim({
    [QUICK_SAVE_KEY]: quickRaw({ ended: true }),
    [SLOTS[0]]: campaignRaw(),
  }));
  // Rápida: 3 concessões acessíveis (2 concluídas + 1 desbloqueada).
  // Campanha na região 2: região 1 concluída + atual em progresso.
  assert.equal(state.mapsUnlocked, 5);
  assert.equal(state.mapsCard, '5 de 8 terrenos desbloqueados');
});

test('saved profile feeds chip and card with real name/level/XP', () => {
  const storage = storageShim({
    [PROFILE_KEY]: encodeProfile({ name: 'Jeff', avatar: 'torre' }),
    [QUICK_SAVE_KEY]: quickRaw({ ended: true }),
    [SLOTS[0]]: campaignRaw(),
  });
  assert.equal(hasSavedProfile(storage), true);
  const state = hubState(storage);
  assert.equal(state.hasProfile, true);
  assert.equal(state.profileName, 'Jeff');
  assert.equal(state.profileAvatar, '▲');
  assert.ok(state.profileLevel >= 1 && state.profileXp > 0);
  assert.match(state.profileCard, /^Jeff · Nível \d+ · [\d.]+ XP$/);
  assert.ok(state.achievementsUnlocked > 0);
  assert.equal(state.achievementsCard, `${state.achievementsUnlocked} de ${ACHIEVEMENTS.length} conquistas desbloqueadas`);
});

test('corrupt saves and profile fall back to the initial HUD, no throw', () => {
  const storage = storageShim({
    [QUICK_SAVE_KEY]: '{corrupt',
    [SLOTS[0]]: 'not-a-save',
    [PROFILE_KEY]: JSON.stringify({ version: 99, name: 'X', avatar: 'torre' }),
  });
  assert.equal(hasSavedProfile(storage), false);
  const state = hubState(storage);
  assert.equal(state.primaryLabel, 'JOGAR');
  assert.equal(state.status, 'Nenhuma partida salva neste aparelho');
  assert.equal(state.hasProfile, false);
});

test('UI tap sound follows the real effects preference (settings.sound)', () => {
  assert.equal(hubState(storageShim({ [QUICK_SAVE_KEY]: quickRaw({ sound: true }) })).soundEnabled, true);
  assert.equal(hubState(storageShim({ [QUICK_SAVE_KEY]: quickRaw({ sound: false }) })).soundEnabled, false);
});

test('hub page structure: hero, primary, cards, footer, reduced motion, no online promises', () => {
  const page = readFileSync(new URL('../src/pages/jogos/index.astro', import.meta.url), 'utf8');
  for (const marker of [
    'data-hub-status', 'data-hub-profile-chip', 'data-hub-primary',
    'data-hub-primary-label', 'data-hub-card={card.id}',
    // JOGAR/CONTINUAR entra direto na gameplay, sem a tela de opções.
    'petroleo/?jogar=1',
    'Cada terreno esconde uma oportunidade. Cada decisão constrói seu império.',
    'ouro-subsolo-reduced-motion-v1', 'prefers-reduced-motion',
    'env(safe-area-inset-top)', 'id="creditos"', 'hub.js',
    'Voltar ao Console do Jeff',
  ]) assert.ok(page.includes(marker), `hub marker missing: ${marker}`);
  const body = page.slice(page.indexOf('<body>')).replace(/<script[\s\S]*?<\/script>/g, '');
  for (const forbidden of ['Jogar Online', 'ranking online', 'salvamento em nuvem', 'em breve']) {
    assert.ok(!body.toLowerCase().includes(forbidden.toLowerCase()), `hub must not promise: ${forbidden}`);
  }
});

console.log(`\n${suites.length} hub suites passed.`);
