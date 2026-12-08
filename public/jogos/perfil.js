// Perfil do jogador do Ouro do Subsolo (Fase 8 da evolução).
//
// Este módulo vive fora de public/jogos/petroleo/ de propósito: ele é só da
// web (hub/perfil/conquistas) e não entra nos pacotes YouTube Playables nem
// no APK, que copiam as pastas do jogo.
//
// Regras de ouro:
// - O perfil tem envelope próprio (ouro-subsolo-profile-v1) e guarda SÓ nome
//   e avatar escolhidos pelo jogador.
// - Estatísticas, XP e conquistas são DERIVADOS dos saves v2 (partida
//   rápida) e v3 (campanha), lidos somente-leitura pelos decoders oficiais.
//   Nada aqui escreve, apaga ou migra os saves v2/v3.
// - Sem servidor, perfil e conquistas são locais e cosméticos: valem neste
//   aparelho e neste navegador.
import { decodeSave } from './petroleo/modules/persistence.js';
import { decode as decodeCampaignSave } from './petroleo/enterprise/persistence.js';
import { SLOTS, ACTIVE_SLOT } from './petroleo/enterprise/storage.js';
import { REGIONS, RULES } from './petroleo/enterprise/config.js';
import { standings } from './petroleo/enterprise/campaign.js';

export const PROFILE_KEY = 'ouro-subsolo-profile-v1';
export const PROFILE_VERSION = 1;
export const QUICK_SAVE_KEY = 'ouro-subsolo-save-v2';

export const AVATARS = Object.freeze([
  { id: 'diamante', glyph: '◆', label: 'Diamante' },
  { id: 'sonda', glyph: '◎', label: 'Sonda' },
  { id: 'bandeira', glyph: '⚑', label: 'Bandeira' },
  { id: 'estrela', glyph: '★', label: 'Estrela' },
  { id: 'torre', glyph: '▲', label: 'Torre' },
  { id: 'gota', glyph: '●', label: 'Gota de óleo' },
]);
const avatarIds = new Set(AVATARS.map(a => a.id));

// --- Envelope do perfil ------------------------------------------------------
export function defaultProfile() { return { name: '', avatar: 'diamante' }; }

export function sanitizeProfile(input) {
  const name = typeof input?.name === 'string' ? input.name.trim().slice(0, 24) : '';
  const avatar = avatarIds.has(input?.avatar) ? input.avatar : 'diamante';
  return { name, avatar };
}

export function encodeProfile(profile) {
  return JSON.stringify({ version: PROFILE_VERSION, ...sanitizeProfile(profile) });
}

export function decodeProfile(raw) {
  if (!raw || typeof raw !== 'string') return defaultProfile();
  try {
    const data = JSON.parse(raw);
    if (data.version !== PROFILE_VERSION) return defaultProfile();
    return sanitizeProfile(data);
  } catch { return defaultProfile(); }
}

export function readProfile(storage) {
  try { return decodeProfile(storage.getItem(PROFILE_KEY)); } catch { return defaultProfile(); }
}

export function writeProfile(storage, profile) {
  const clean = sanitizeProfile(profile);
  try { storage.setItem(PROFILE_KEY, encodeProfile(clean)); return true; } catch { return false; }
}

// --- Leitura dos saves (somente leitura) --------------------------------------
// A campanha tem 3 espaços independentes; o perfil soma o que cada save
// atual registra (o histórico de uma campanha é reiniciado ao começar outra
// no mesmo espaço — os agregados são um retrato dos saves atuais).
export function readSaves(storage) {
  let quick = null;
  try {
    const raw = storage.getItem(QUICK_SAVE_KEY);
    if (raw) { const saved = decodeSave(raw); if (!saved.invalid) quick = saved; }
  } catch { /* Sem armazenamento: perfil zerado. */ }
  const campaigns = [];
  try {
    for (const key of SLOTS) {
      const raw = storage.getItem(key);
      if (!raw) continue;
      const state = decodeCampaignSave(raw);
      if (state) campaigns.push(state.campaign);
    }
  } catch { /* Idem. */ }
  return { quick, campaigns };
}

// --- Agregados ------------------------------------------------------------------
// Cada campo nasce de um dado que os saves realmente guardam:
// - rápida: progress.completed/best (persistence v2) e a partida salva
//   encerrada (game.sold), quando existe;
// - campanha: campaign.history (temporadas liquidadas: profit/medals/sold),
//   campaign.finished/shares/debt/tech e o ranking oficial (standings).
export function aggregateSaves(quick, campaigns = []) {
  const progress = quick?.progress ?? null;
  const quickCompleted = progress ? progress.completed.filter(Boolean).length : 0;
  const quickSavedGame = quick?.game ?? null;
  const quickBarrels = quickSavedGame?.ended ? Math.floor(quickSavedGame.sold) : 0;

  let seasons = 0, seasonMedals = 0, profitableSeasons = 0, campaignBarrels = 0;
  let campaignsFinished = 0, campaignsWon = 0, wonWithoutDebt = false;
  let bestWealth = 0, maxShares = 0, maxRegion = -1, maxTechLevels = 0;
  for (const campaign of campaigns) {
    seasons += campaign.history.length;
    seasonMedals += campaign.history.reduce((sum, h) => sum + h.medals, 0);
    profitableSeasons += campaign.history.filter(h => h.profit > 0).length;
    campaignBarrels += campaign.history.reduce((sum, h) => sum + Math.floor(h.sold), 0);
    bestWealth = Math.max(bestWealth, Math.floor(campaign.cash - campaign.debt));
    maxShares = Math.max(maxShares, campaign.shares);
    maxRegion = Math.max(maxRegion, campaign.region);
    maxTechLevels = Math.max(maxTechLevels, Object.values(campaign.tech).reduce((sum, n) => sum + n, 0));
    if (campaign.finished) {
      campaignsFinished++;
      const winner = standings(campaign)[0];
      if (winner?.player) {
        campaignsWon++;
        if (campaign.debt === 0) wonWithoutDebt = true;
      }
    }
  }
  return {
    quickCompleted,
    quickAllCompleted: quickCompleted === 3,
    quickBest: progress ? Math.floor(progress.best) : 0,
    quickUnlocked: progress ? progress.unlocked : 0,
    seasons, seasonMedals, profitableSeasons,
    campaignsFinished, campaignsWon, wonWithoutDebt,
    barrelsSold: campaignBarrels + quickBarrels,
    campaignBarrels, quickBarrels,
    bestWealth, maxShares, maxRegion, maxTechLevels,
    hasAnyProgress: quickCompleted > 0 || seasons > 0,
  };
}

// --- Detalhe da campanha (Fase 7: integração às telas) ---------------------------
// A campanha já guarda tudo isto no save v3; a Fase 7 só expõe nas telas.
// Campos reais de campaign.history (gravados por finishSeason em
// enterprise/campaign.js): season, region, profit (já líquido do arrendamento
// do terreno), medals (quantas das 3 metas da temporada foram atingidas),
// sold (barris vendidos) e bonus (recompensa em patrimônio da temporada).
export function campaignHistoryEntries(campaign) {
  if (!campaign) return [];
  return campaign.history.map(h => ({
    season: h.season,
    region: h.region,
    regionName: REGIONS[h.region]?.name ?? `Região ${h.region + 1}`,
    profit: Math.floor(h.profit),
    medals: h.medals,
    goalsTotal: 3,
    sold: Math.floor(h.sold),
    bonus: Math.floor(h.bonus),
  }));
}

// Desfecho de uma campanha encerrada, pelo ranking oficial (standings):
// posição do jogador, participações e patrimônio líquido finais.
export function campaignOutcome(campaign) {
  if (!campaign?.finished) return null;
  const table = standings(campaign);
  const position = table.findIndex(row => row.player) + 1;
  return {
    position, total: table.length, won: position === 1,
    shares: campaign.shares, wealth: Math.floor(campaign.cash - campaign.debt),
  };
}

export function campaignDetail(campaign) {
  if (!campaign) return null;
  return {
    season: campaign.season,
    totalSeasons: RULES.seasons,
    region: campaign.region,
    regionName: REGIONS[campaign.region]?.name ?? `Região ${campaign.region + 1}`,
    finished: !!campaign.finished,
    shares: campaign.shares,
    wealth: Math.floor(campaign.cash - campaign.debt),
    history: campaignHistoryEntries(campaign),
    outcome: campaignOutcome(campaign),
  };
}

// Lê os 3 espaços da campanha identificando o ativo (mesma chave que a
// própria campanha e a tela de mapas usam), sem escrever nada.
export function readCampaignSection(storage) {
  const empty = { activeSlot: 0, active: null, others: [] };
  try {
    const rawSlot = Number(storage.getItem(ACTIVE_SLOT));
    const activeSlot = Number.isInteger(rawSlot) && rawSlot >= 0 && rawSlot < SLOTS.length ? rawSlot : 0;
    const slots = SLOTS.map((key, slot) => {
      const raw = storage.getItem(key);
      if (!raw) return { slot, campaign: null };
      const state = decodeCampaignSave(raw);
      return { slot, campaign: state ? state.campaign : null };
    });
    return {
      activeSlot,
      active: campaignDetail(slots[activeSlot]?.campaign ?? null),
      others: slots
        .filter(entry => entry.slot !== activeSlot && entry.campaign)
        .map(entry => ({ slot: entry.slot, detail: campaignDetail(entry.campaign) })),
    };
  } catch { return empty; }
}

// --- XP e nível -------------------------------------------------------------------
// Tabela documentada (PR da Fase 8): cada feito vale XP uma única vez por
// registro no save — como os agregados são um retrato dos saves atuais, o XP
// é recalculado do zero a cada leitura, sem contador próprio para dessincronizar.
export const XP_RULES = Object.freeze([
  { id: 'quickCompleted', label: 'por concessão concluída (partida rápida)', points: 100 },
  { id: 'seasons', label: 'por temporada concluída (campanha)', points: 60 },
  { id: 'seasonMedals', label: 'por medalha de temporada', points: 25 },
  { id: 'campaignsFinished', label: 'por campanha concluída', points: 300 },
  { id: 'campaignsWon', label: 'por campanha vencida', points: 500 },
  { id: 'barrelsSold', label: 'a cada 100 barris vendidos', points: 1, per: 100 },
]);
export const LEVEL_THRESHOLDS = Object.freeze([0, 100, 250, 450, 700, 1000, 1400, 1900, 2500, 3200]);

export function xpBreakdown(stats) {
  const parts = XP_RULES.map(rule => {
    const count = rule.per ? Math.floor(stats[rule.id] / rule.per) : stats[rule.id];
    return { ...rule, count, xp: count * rule.points };
  });
  return { parts, total: parts.reduce((sum, p) => sum + p.xp, 0) };
}

export function levelFor(xp) {
  let level = 1;
  for (let i = 0; i < LEVEL_THRESHOLDS.length; i++) if (xp >= LEVEL_THRESHOLDS[i]) level = i + 1;
  const currentFloor = LEVEL_THRESHOLDS[level - 1];
  const nextFloor = LEVEL_THRESHOLDS[level] ?? null;
  return {
    level, xp, currentFloor, nextFloor,
    intoLevel: xp - currentFloor,
    span: nextFloor === null ? null : nextFloor - currentFloor,
    progress: nextFloor === null ? 1 : (xp - currentFloor) / (nextFloor - currentFloor),
  };
}

// --- Conquistas ---------------------------------------------------------------------
// Lista declarativa: cada conquista lê UM agregado verificável. target é o
// valor que desbloqueia; value é o progresso atual derivado dos saves.
export const ACHIEVEMENTS = Object.freeze([
  { id: 'primeira-conclusao', name: 'Primeira conclusão', description: 'Conclua uma concessão da partida rápida ou uma temporada da campanha.', target: 1, value: s => Math.max(s.quickCompleted, Math.min(1, s.seasons)) },
  { id: 'todas-concessoes', name: 'Terreno conhecido', description: 'Conclua as três concessões da partida rápida.', target: 3, value: s => s.quickCompleted },
  { id: 'capital-2500', name: 'Capital de respeito', description: 'Termine uma partida rápida com capital final de $ 2.500 ou mais.', target: 2500, value: s => s.quickBest },
  { id: 'capital-5000', name: 'Magnata da rápida', description: 'Termine uma partida rápida com capital final de $ 5.000 ou mais.', target: 5000, value: s => s.quickBest },
  { id: 'primeira-temporada', name: 'Primeira temporada', description: 'Conclua uma temporada (missão) da campanha empresarial.', target: 1, value: s => s.seasons },
  { id: 'temporada-lucrativa', name: 'Temporada no azul', description: 'Conclua uma temporada (missão) da campanha com lucro positivo.', target: 1, value: s => s.profitableSeasons },
  { id: 'lucros-5', name: 'Operação consistente', description: 'Conclua 5 temporadas (missões) da campanha com lucro positivo.', target: 5, value: s => s.profitableSeasons },
  { id: 'barris-100', name: 'Primeiros barris', description: 'Venda 100 barris de petróleo (campanha e partida rápida).', target: 100, value: s => s.barrelsSold },
  { id: 'barris-1000', name: 'Mil barris', description: 'Venda 1.000 barris de petróleo.', target: 1000, value: s => s.barrelsSold },
  { id: 'barris-10000', name: 'Dez mil barris', description: 'Venda 10.000 barris de petróleo.', target: 10000, value: s => s.barrelsSold },
  { id: 'medalhas-5', name: 'Coleção de medalhas', description: 'Some 5 medalhas de temporada na campanha.', target: 5, value: s => s.seasonMedals },
  { id: 'medalhas-15', name: 'Quadro de honra', description: 'Some 15 medalhas de temporada na campanha.', target: 15, value: s => s.seasonMedals },
  { id: 'todas-regioes', name: 'Cinco regiões', description: 'Alcance a quinta região da campanha (Fronteira Gelada).', target: 4, value: s => s.maxRegion },
  { id: 'pesquisador', name: 'Departamento de pesquisa', description: 'Some 5 níveis de tecnologia numa campanha.', target: 5, value: s => s.maxTechLevels },
  { id: 'acionista', name: 'Sócio da cidade', description: 'Detenha 25 participações da cidade numa campanha.', target: 25, value: s => s.maxShares },
  { id: 'patrimonio-20000', name: 'Patrimônio de $ 20 mil', description: 'Alcance patrimônio líquido de $ 20.000 numa campanha.', target: 20000, value: s => s.bestWealth },
  { id: 'primeira-campanha', name: 'Campanha completa', description: 'Conclua uma campanha empresarial inteira (10 temporadas/missões).', target: 1, value: s => s.campaignsFinished },
  { id: 'dono-da-cidade', name: 'Dono da cidade', description: 'Vença uma campanha empresarial no ranking final.', target: 1, value: s => s.campaignsWon },
  { id: 'sem-divida', name: 'Sem dever nada', description: 'Vença uma campanha com a dívida zerada no fim.', target: 1, value: s => (s.wonWithoutDebt ? 1 : 0) },
  { id: 'veterano', name: 'Veterano do subsolo', description: 'Conclua 20 temporadas (missões) de campanha no total.', target: 20, value: s => s.seasons },
]);

export function evaluateAchievements(stats) {
  return ACHIEVEMENTS.map(def => {
    const value = Math.max(0, Math.floor(def.value(stats)));
    return {
      id: def.id, name: def.name, description: def.description, target: def.target,
      value, unlocked: value >= def.target,
      progress: Math.min(1, value / def.target),
    };
  });
}

// --- Montagem das páginas (só no navegador) -----------------------------------------
const money = value => '$ ' + Math.floor(value).toLocaleString('pt-BR');
const num = value => Math.floor(value).toLocaleString('pt-BR');

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function loadLocal() {
  try {
    const { quick, campaigns } = readSaves(localStorage);
    return {
      profile: readProfile(localStorage),
      stats: aggregateSaves(quick, campaigns),
      campaignSection: readCampaignSection(localStorage),
    };
  } catch {
    return {
      profile: defaultProfile(), stats: aggregateSaves(null, []),
      campaignSection: { activeSlot: 0, active: null, others: [] },
    };
  }
}

function statCard(label, value, hint) {
  const card = el('article', 'stat-card');
  card.append(el('span', 'stat-label', label), el('strong', 'stat-value', value));
  if (hint) card.append(el('span', 'stat-hint', hint));
  return card;
}

function campaignSummaryLine(slot, detail) {
  if (detail.finished) return `Espaço ${slot + 1} · campanha concluída (${detail.totalSeasons} temporadas)`;
  return `Espaço ${slot + 1} · temporada ${detail.season + 1} de ${detail.totalSeasons} · região atual: ${detail.regionName}`;
}

function buildCampaignSection(campaignSection) {
  const section = el('section', 'campaign-section');
  section.append(el('h2', 'section-title', 'Campanha — temporadas (missões da campanha)'));
  section.append(el('p', 'note', 'Na campanha, cada temporada é uma missão: concluir a operação da temporada registra o resultado abaixo. Os dados vêm do histórico gravado no save da campanha deste aparelho, sem alterá-lo.'));
  const { activeSlot, active, others } = campaignSection;
  if (!active && !others.length) {
    section.append(el('p', 'note', 'Nenhuma campanha salva neste aparelho ainda. Comece uma campanha para ver aqui o histórico das temporadas.'));
    return section;
  }
  if (active) {
    section.append(el('p', 'intro', campaignSummaryLine(activeSlot, active)));
    if (active.outcome) {
      const outcome = active.outcome;
      section.append(el('p', 'intro', outcome.won
        ? `Desfecho: você venceu a campanha — ${outcome.position}º de ${outcome.total} no ranking final, com ${num(outcome.shares)} participações e patrimônio líquido de ${money(outcome.wealth)}.`
        : `Desfecho: ${outcome.position}º de ${outcome.total} no ranking final, com ${num(outcome.shares)} participações e patrimônio líquido de ${money(outcome.wealth)}.`));
    }
    if (active.history.length) {
      const list = el('div', 'history-list');
      for (const entry of [...active.history].reverse()) {
        const item = el('article', 'history-item');
        const head = el('div', 'history-head');
        head.append(
          el('strong', '', `Temporada ${entry.season + 1} (missão ${entry.season + 1})`),
          el('span', 'badge', entry.regionName),
        );
        item.append(head, el('p', 'desc', `Resultado após o terreno: ${money(entry.profit)} · ${entry.medals} de ${entry.goalsTotal} metas (medalhas) · ${num(entry.sold)} barris vendidos · bônus ${money(entry.bonus)}`));
        list.append(item);
      }
      section.append(list);
    } else if (!active.finished) {
      section.append(el('p', 'note', 'Nenhuma temporada concluída neste espaço ainda — o primeiro resultado aparece aqui.'));
    }
  } else {
    section.append(el('p', 'note', `O espaço ativo (${activeSlot + 1}) não tem campanha salva; o resumo abaixo é dos outros espaços deste aparelho.`));
  }
  for (const other of others) {
    const line = campaignSummaryLine(other.slot, other.detail);
    const outcome = other.detail.outcome;
    section.append(el('p', 'note', outcome
      ? `${line} · desfecho: ${outcome.position}º de ${outcome.total} no ranking final, ${num(outcome.shares)} participações.`
      : `${line} · ${other.detail.history.length} temporada(s) concluída(s).`));
  }
  return section;
}

function renderProfile(root) {
  const { profile, stats, campaignSection } = loadLocal();
  const xp = xpBreakdown(stats);
  const level = levelFor(xp.total);
  root.replaceChildren();

  const head = el('div', 'profile-head');
  const avatar = el('span', 'avatar-big', AVATARS.find(a => a.id === profile.avatar)?.glyph ?? '◆');
  avatar.setAttribute('aria-hidden', 'true');
  const headTexts = el('div', 'profile-head-texts');
  headTexts.append(
    el('strong', 'profile-name', profile.name || 'Sem nome ainda'),
    el('span', 'profile-level', `Nível ${level.level} · ${num(xp.total)} XP`),
  );
  head.append(avatar, headTexts);
  root.append(head);

  const xpBox = el('div', 'xp-box');
  const bar = el('progress', 'xp-bar');
  bar.max = 1; bar.value = level.progress;
  bar.setAttribute('aria-label', `Progresso de XP no nível ${level.level}`);
  xpBox.append(bar, el('p', 'note', level.nextFloor === null
    ? 'Nível máximo da tabela atual. O XP continua somando para futuras tabelas.'
    : `Faltam ${num(level.nextFloor - xp.total)} XP para o nível ${level.level + 1}.`));
  root.append(xpBox);

  const form = el('form', 'profile-form');
  const nameLabel = el('label', 'field');
  nameLabel.append(el('span', '', 'Nome do jogador'));
  const nameInput = document.createElement('input');
  nameInput.type = 'text'; nameInput.maxLength = 24; nameInput.value = profile.name;
  nameInput.placeholder = 'Ex.: Jeff'; nameInput.autocomplete = 'off';
  nameInput.setAttribute('aria-label', 'Nome do jogador');
  nameLabel.append(nameInput);
  form.append(nameLabel);

  const avatarField = el('fieldset', 'field');
  avatarField.append(el('legend', '', 'Avatar'));
  const avatarRow = el('div', 'avatar-row');
  for (const option of AVATARS) {
    const label = el('label', 'avatar-option');
    const radio = document.createElement('input');
    radio.type = 'radio'; radio.name = 'avatar'; radio.value = option.id;
    radio.checked = profile.avatar === option.id;
    radio.setAttribute('aria-label', `Avatar ${option.label}`);
    const face = el('span', 'avatar-face', option.glyph);
    label.append(radio, face, el('span', 'avatar-name', option.label));
    avatarRow.append(label);
  }
  avatarField.append(avatarRow);
  form.append(avatarField);

  const saveButton = el('button', 'play', 'Salvar perfil');
  saveButton.type = 'submit';
  const status = el('p', 'note'); status.setAttribute('role', 'status');
  form.append(saveButton, status);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const chosen = form.querySelector('input[name="avatar"]:checked')?.value ?? 'diamante';
    const ok = writeProfile(localStorage, { name: nameInput.value, avatar: chosen });
    status.textContent = ok ? 'Perfil salvo neste aparelho.' : 'Não foi possível salvar (armazenamento indisponível).';
    if (ok) renderProfile(root);
  });
  root.append(form);

  const statsSection = el('section', 'stats-section');
  statsSection.append(el('h2', 'section-title', 'Estatísticas'));
  const grid = el('div', 'grid');
  grid.append(
    statCard('Concessões concluídas', `${stats.quickCompleted} de 3`, 'Partida rápida'),
    statCard('Melhor capital (rápida)', money(stats.quickBest), 'Capital final da melhor partida salva'),
    statCard('Temporadas concluídas', num(stats.seasons), 'Campanha empresarial — cada temporada é uma missão'),
    statCard('Medalhas de temporada', num(stats.seasonMedals), 'Campanha empresarial'),
    statCard('Barris vendidos', num(stats.barrelsSold), 'Campanha + última rápida concluída salva'),
    statCard('Campanhas concluídas', num(stats.campaignsFinished), 'De 10 temporadas'),
    statCard('Campanhas vencidas', num(stats.campaignsWon), 'Primeiro lugar no ranking final'),
    statCard('Maior patrimônio líquido', money(stats.bestWealth), 'Campanha, caixa menos dívida'),
  );
  statsSection.append(grid);
  root.append(statsSection);

  root.append(buildCampaignSection(campaignSection));

  const xpDetails = el('details', 'xp-details');
  const summary = el('summary', '', 'Como o XP é calculado');
  const list = el('ul', 'meta');
  for (const part of xp.parts) {
    if (!part.count) continue;
    list.append(el('li', '', `${part.label}: ${num(part.count)} × ${part.points} = ${num(part.xp)} XP`));
  }
  if (!list.children.length) list.append(el('li', '', 'Nenhum feito registrado ainda — conclua uma partida para começar.'));
  xpDetails.append(summary, list);
  root.append(xpDetails);
  root.append(el('p', 'note', 'O perfil lê os saves atuais deste aparelho (partida rápida e espaços da campanha) sem alterá-los. Tempo de jogo não é exibido: os saves não registram a duração das partidas.'));
}

function renderAchievements(root) {
  const { stats } = loadLocal();
  const evaluated = evaluateAchievements(stats);
  root.replaceChildren();
  const unlocked = evaluated.filter(a => a.unlocked).length;
  root.append(el('p', 'intro', `${unlocked} de ${evaluated.length} conquistas desbloqueadas neste aparelho.`));
  const grid = el('div', 'grid');
  for (const item of evaluated) {
    const card = el('article', 'map-card');
    card.dataset.state = item.unlocked ? 'concluido' : 'bloqueado';
    const body = el('div', 'card-body');
    const head = el('div', 'card-head');
    head.append(el('h3', '', item.name), el('span', 'badge', item.unlocked ? 'Desbloqueada' : 'Bloqueada'));
    body.append(head, el('p', 'desc', item.description));
    if (item.target > 1) {
      const bar = el('progress', 'xp-bar');
      bar.max = 1; bar.value = item.progress;
      bar.setAttribute('aria-label', `Progresso: ${num(item.value)} de ${num(item.target)}`);
      body.append(bar, el('p', 'note', `${num(Math.min(item.value, item.target))} de ${num(item.target)}`));
    }
    card.append(body);
    grid.append(card);
  }
  root.append(grid);
  root.append(el('p', 'note', 'Conquistas locais e cosméticas: sem servidor, elas valem neste aparelho e são recalculadas dos seus saves a cada visita — nada é enviado nem validado fora daqui.'));
}

if (typeof document !== 'undefined') {
  const boot = () => {
    const profileRoot = document.getElementById('profile-root');
    if (profileRoot) renderProfile(profileRoot);
    const achievementsRoot = document.getElementById('achievements-root');
    if (achievementsRoot) renderAchievements(achievementsRoot);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
}
