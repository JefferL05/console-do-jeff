// HUD da tela inicial (hub) do Ouro do Subsolo — redesign mobile.
//
// Este módulo vive fora de public/jogos/petroleo/ de propósito: ele é só da
// web (tela inicial) e não entra nos pacotes YouTube Playables nem no APK,
// que copiam as pastas do jogo.
//
// Regra de ouro: SOMENTE LEITURA. Status, botão JOGAR/CONTINUAR e os dados
// dos cards são derivados dos saves reais deste aparelho reutilizando os
// módulos que já leem esses dados (perfil.js, mapas.js, configuracoes.js) —
// nenhuma lógica de agregação é duplicada aqui e nada é escrito.
import {
  AVATARS, PROFILE_KEY, PROFILE_VERSION,
  readProfile, readSaves, aggregateSaves, readCampaignSection,
  xpBreakdown, levelFor, evaluateAchievements,
} from './perfil.js';
import { readQuick, readCampaign, quickMaps, campaignMaps } from './mapas.js';
import { readQuickSettings } from './configuracoes.js';

const num = value => Math.floor(value).toLocaleString('pt-BR');

// Perfil "salvo" é diferente de perfil padrão: só há chip com nome/nível se
// o jogador realmente salvou um perfil (envelope v1 válido) neste aparelho.
export function hasSavedProfile(storage) {
  try {
    const raw = storage.getItem(PROFILE_KEY);
    if (!raw) return false;
    return JSON.parse(raw)?.version === PROFILE_VERSION;
  } catch { return false; }
}

// Estado completo da HUD a partir dos saves. Função pura em relação ao
// storage recebido — é o que a suíte check:hub exercita com saves reais.
export function hubState(storage) {
  let quick = null, campaigns = [], profile = null, savedProfile = false;
  let campaignSection = { activeSlot: 0, active: null, others: [] };
  let mapsUnlocked = 0, mapsTotal = 0, soundEnabled = false;
  try {
    ({ quick, campaigns } = readSaves(storage));
    profile = readProfile(storage);
    savedProfile = hasSavedProfile(storage);
    campaignSection = readCampaignSection(storage);
    const quickInfo = readQuick(storage);
    const cards = [
      ...quickMaps(quickInfo.progress, quickInfo.activeProfile),
      ...campaignMaps(readCampaign(storage)),
    ];
    mapsTotal = cards.length;
    mapsUnlocked = cards.filter(card => card.state !== 'bloqueado').length;
    soundEnabled = readQuickSettings(storage).sound;
  } catch { /* Sem armazenamento: HUD no estado inicial honesto. */ }

  const stats = aggregateSaves(quick, campaigns);
  const xp = xpBreakdown(stats).total;
  const level = levelFor(xp).level;
  const achievements = evaluateAchievements(stats);
  const achievementsUnlocked = achievements.filter(a => a.unlocked).length;

  // CONTINUAR só quando existe partida rápida salva EM ANDAMENTO (save v2
  // válido com game não encerrado). Campanha salva sozinha não muda o botão.
  const quickInProgress = !!(quick?.game && !quick.game.ended);
  const activeCampaign = campaignSection.active;
  const otherCampaign = campaignSection.others[0]?.detail ?? null;
  const anyCampaign = campaigns.length > 0;
  const campaignInProgress = !!((activeCampaign && !activeCampaign.finished) ||
    campaignSection.others.some(o => !o.detail.finished));

  let status;
  if (quickInProgress) status = 'Partida rápida em andamento neste aparelho';
  else if (campaignInProgress) status = 'Campanha salva neste aparelho';
  else if (anyCampaign) status = 'Campanha concluída salva neste aparelho';
  else if (stats.hasAnyProgress || savedProfile) status = 'Progresso salvo neste aparelho';
  else status = 'Nenhuma partida salva neste aparelho';

  let campaignCard;
  if (activeCampaign && !activeCampaign.finished) {
    campaignCard = `Temporada ${activeCampaign.season + 1} de ${activeCampaign.totalSeasons} — ${activeCampaign.regionName}`;
  } else if (activeCampaign?.finished) {
    campaignCard = activeCampaign.outcome?.won
      ? 'Campanha vencida — jogue outra temporada'
      : 'Campanha concluída — tente de novo';
  } else if (otherCampaign) {
    campaignCard = 'Campanha salva em outro espaço';
  } else {
    campaignCard = 'Dez temporadas · Cinco regiões';
  }

  const avatarGlyph = AVATARS.find(a => a.id === profile?.avatar)?.glyph ?? '◆';
  return {
    status,
    primaryLabel: quickInProgress ? 'CONTINUAR' : 'JOGAR',
    primaryCaption: quickInProgress
      ? 'Retome a partida rápida salva neste aparelho'
      : campaignInProgress
        ? 'Nova partida rápida — sua campanha continua no card abaixo'
        : 'Partida rápida: explore, perfure e venda no momento certo',
    quickInProgress,
    campaignCard,
    mapsCard: `${num(mapsUnlocked)} de ${num(mapsTotal)} terrenos desbloqueados`,
    mapsUnlocked, mapsTotal,
    hasProfile: savedProfile,
    profileName: savedProfile ? (profile.name || 'Sem nome ainda') : null,
    profileAvatar: avatarGlyph,
    profileLevel: level,
    profileXp: xp,
    profileCard: savedProfile
      ? `${profile.name || 'Sem nome ainda'} · Nível ${level} · ${num(xp)} XP`
      : 'Crie seu nome e avatar e acompanhe nível e XP',
    achievementsCard: `${num(achievementsUnlocked)} de ${num(achievements.length)} conquistas desbloqueadas`,
    achievementsUnlocked,
    achievementsTotal: achievements.length,
    soundEnabled,
  };
}

// --- Montagem da página (só no navegador) ------------------------------------
function setText(selector, text) {
  const node = document.querySelector(selector);
  if (node) node.textContent = text;
}

function applyState(state) {
  setText('[data-hub-status]', state.status);
  setText('[data-hub-primary-label]', state.primaryLabel);
  setText('[data-hub-primary-caption]', state.primaryCaption);
  setText('[data-hub-card="campanha"]', state.campaignCard);
  setText('[data-hub-card="mapas"]', state.mapsCard);
  setText('[data-hub-card="perfil"]', state.profileCard);
  setText('[data-hub-card="conquistas"]', state.achievementsCard);
  const chip = document.querySelector('[data-hub-profile-chip]');
  if (chip) {
    chip.querySelector('[data-hub-chip-avatar]').textContent = state.profileAvatar;
    chip.querySelector('[data-hub-chip-text]').textContent = state.hasProfile
      ? `${state.profileName} · Nível ${state.profileLevel}`
      : 'Criar perfil';
    chip.setAttribute('aria-label', state.hasProfile
      ? `Perfil de ${state.profileName}, nível ${state.profileLevel}`
      : 'Criar perfil do jogador');
  }
}

// Clique de UI sintetizado (Web Audio), só após gesto do usuário e só se o
// jogador ligou os efeitos sonoros nas Configurações (settings.sound do
// envelope v2, a mesma preferência que a partida rápida lê). Sem essa
// preferência ligada, a HUD é silenciosa — nada de som imposto.
let audioCtx = null;
function tapSound() {
  try {
    const AudioCtor = window.AudioContext || window['webkitAudioContext'];
    if (!AudioCtor) return;
    audioCtx ??= new AudioCtor();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, t);
    osc.frequency.exponentialRampToValueAtTime(420, t + 0.07);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.06, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(t); osc.stop(t + 0.1);
  } catch { /* Sem Web Audio: navegação segue silenciosa. */ }
}

if (typeof document !== 'undefined') {
  const boot = () => {
    let state;
    try { state = hubState(localStorage); } catch { return; }
    applyState(state);
    if (state.soundEnabled) {
      document.querySelectorAll('a[data-hub-tap]').forEach(link => {
        link.addEventListener('pointerdown', tapSound, { passive: true });
      });
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
}
