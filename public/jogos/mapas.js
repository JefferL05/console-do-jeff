// Tela de mapas do Ouro do Subsolo (Fases 5–6 da evolução).
//
// Este módulo vive fora de public/jogos/petroleo/ de propósito: ele é só da
// web (hub/mapas) e não entra nos pacotes YouTube Playables nem no APK, que
// copiam as pastas do jogo. Ele importa os configs e geradores reais do jogo
// — nenhum mapa é listado à mão aqui: novo perfil/região nos configs aparece
// na tela automaticamente.
//
// Regra de ouro: SOMENTE LEITURA dos saves (v2 da rápida e v3 da campanha).
// Nada aqui escreve, apaga ou migra progresso.
import { CONFIG, PROFILES } from './petroleo/modules/config.js';
import { generateTerrain } from './petroleo/modules/terrain.js';
import { decodeSave } from './petroleo/modules/persistence.js';
import { REGIONS, RULES } from './petroleo/enterprise/config.js';
import { generateField } from './petroleo/enterprise/exploration.js';
import { decode as decodeCampaignSave } from './petroleo/enterprise/persistence.js';
import { SLOTS, ACTIVE_SLOT } from './petroleo/enterprise/storage.js';

export const SHOWCASE_SEED = 987654321;
export const QUICK_SAVE_KEY = 'ouro-subsolo-save-v2';
export const STATE_LABELS = Object.freeze({
  desbloqueado: 'Desbloqueado',
  bloqueado: 'Bloqueado',
  'em-progresso': 'Em progresso',
  concluido: 'Concluído',
});

const money = value => '$ ' + Math.floor(value).toLocaleString('pt-BR');
export function difficultyLabel(goal) {
  if (goal <= 1000) return 'Inicial';
  if (goal <= 2600) return 'Intermediária';
  return 'Avançada';
}

// --- Cartões da partida rápida (concessões) --------------------------------
// progress: progress do save v2 (ou null = ninguém jogou neste aparelho).
// activeProfile: índice da concessão com partida salva em andamento, ou null.
export function quickMaps(progress = null, activeProfile = null) {
  const unlocked = progress?.unlocked ?? 0;
  const completed = progress?.completed ?? PROFILES.map(() => false);
  return PROFILES.map((profile, index) => {
    let state, requirement = null;
    if (completed[index]) state = 'concluido';
    else if (activeProfile === index) state = 'em-progresso';
    else if (index <= unlocked) state = 'desbloqueado';
    else { state = 'bloqueado'; requirement = `Conclua ${PROFILES[index - 1].name} para desbloquear.`; }
    return {
      mode: 'quick', index, name: profile.name, subtitle: profile.subtitle,
      description: profile.novelty, goal: profile.goal, color: profile.color,
      state, requirement,
      features: [
        `${profile.count} reservas de petróleo`,
        ...(profile.rock ? ['Camada de rocha — pede a broca reforçada'] : []),
      ],
    };
  });
}

// --- Progresso por região (Fase 7: integração da campanha) -------------------
// Derivado do history[] real do save v3: cada registro guarda a região em que
// a temporada (missão) foi jogada, o lucro líquido e as metas atingidas.
// Sem campanha (ou sem temporadas na região): played 0 e bestProfit null.
export function regionProgress(campaign = null) {
  const perRegion = Math.max(1, Math.round(RULES.seasons / REGIONS.length));
  const history = campaign?.history ?? [];
  return REGIONS.map((_, index) => {
    const entries = history.filter(h => h.region === index);
    return {
      played: entries.length,
      total: perRegion,
      bestProfit: entries.length ? Math.max(...entries.map(h => Math.floor(h.profit))) : null,
    };
  });
}

// --- Cartões da campanha (regiões) -----------------------------------------
// campaign: campaign do slot ativo do save v3 (ou null = sem campanha).
// A campanha avança em ordem: 2 temporadas por região, região derivada da
// temporada. Região anterior = concluída; a atual = em progresso (ou
// desbloqueada quando ainda não há campanha); as seguintes = bloqueadas.
export function campaignMaps(campaign = null) {
  const current = campaign?.region ?? 0;
  const finished = !!campaign?.finished;
  const progress = regionProgress(campaign);
  return REGIONS.map((region, index) => {
    let state, requirement = null;
    if (finished || index < current) state = 'concluido';
    else if (index === current) state = campaign ? 'em-progresso' : 'desbloqueado';
    else { state = 'bloqueado'; requirement = `Desbloqueia na temporada ${index * 2 + 1} da campanha.`; }
    return {
      mode: 'campaign', index, name: region.name,
      subtitle: `Região ${index + 1} de ${REGIONS.length} · temporadas (missões) ${index * 2 + 1}–${index * 2 + 2}`,
      description: region.tip, goal: region.goal, color: region.color,
      state, requirement, progress: progress[index],
      features: [
        `${region.count} reservas de petróleo`,
        ...(region.rock ? ['Camada de rocha'] : []),
        ...(region.gas ? ['Bolsões de gás'] : []),
        ...(region.ice ? ['Gelo — pede a broca térmica'] : []),
      ],
    };
  });
}

// --- Leitura dos saves (somente leitura) ------------------------------------
export function readQuick(storage) {
  try {
    const raw = storage.getItem(QUICK_SAVE_KEY);
    if (!raw) return { progress: null, activeProfile: null };
    const saved = decodeSave(raw);
    if (saved.invalid) return { progress: null, activeProfile: null };
    return {
      progress: saved.progress,
      activeProfile: saved.game && !saved.game.ended ? saved.game.profile : null,
    };
  } catch { return { progress: null, activeProfile: null }; }
}

export function readCampaign(storage) {
  try {
    const slot = Number(storage.getItem(ACTIVE_SLOT));
    const active = Number.isInteger(slot) && slot >= 0 && slot < SLOTS.length ? slot : 0;
    const raw = storage.getItem(SLOTS[active]);
    if (!raw) return null;
    const state = decodeCampaignSave(raw);
    return state ? state.campaign : null;
  } catch { return null; }
}

// --- Destino dos cartões -----------------------------------------------------
export function cardHref(root, card) {
  if (card.state === 'bloqueado') return null;
  return card.mode === 'quick'
    ? `${root}jogos/petroleo/?perfil=${card.index}&jogar=1`
    : `${root}jogos/petroleo/campanha/?regiao=${card.index}`;
}

export function cardAction(card) {
  if (card.mode === 'quick') {
    if (card.state === 'em-progresso') return 'Continuar partida →';
    if (card.state === 'concluido') return 'Jogar novamente →';
    return 'Jogar neste terreno →';
  }
  if (card.state === 'em-progresso') return 'Continuar campanha →';
  if (card.state === 'concluido') return 'Abrir campanha →';
  return 'Começar campanha →';
}

// --- Prévias (mini-canvas) ----------------------------------------------------
// Desenho próprio e leve, mas sobre os terrenos DE VERDADE: a geração é a do
// jogo (generateTerrain/generateField) com uma semente fixa de vitrine.
function strata(ctx, width, surface, height, colors) {
  const band = (height - surface) / colors.length;
  colors.forEach((color, layer) => {
    ctx.beginPath();
    ctx.moveTo(0, surface + layer * band);
    for (let x = 0; x <= width; x += 16) ctx.lineTo(x, surface + layer * band + Math.sin(x / 47 + layer * 1.7) * 3);
    ctx.lineTo(width, height); ctx.lineTo(0, height); ctx.closePath();
    ctx.fillStyle = color; ctx.fill();
  });
}
function sky(ctx, width, surface) {
  const gradient = ctx.createLinearGradient(0, 0, 0, surface);
  gradient.addColorStop(0, '#e8a05c'); gradient.addColorStop(1, '#f6cf8d');
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, width, surface);
  ctx.fillStyle = '#8a6a44'; ctx.fillRect(0, surface - 2, width, 3);
}
function pocket(ctx, x, y, rx, ry, fill, stroke) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill; ctx.fill();
  ctx.lineWidth = 1.6; ctx.strokeStyle = stroke; ctx.stroke();
}

export function drawQuickPreview(canvas, index) {
  const ctx = canvas.getContext('2d'); if (!ctx) return;
  const W = canvas.width, H = canvas.height;
  const sx = W / CONFIG.world.width, sy = H / CONFIG.world.height;
  const surface = CONFIG.world.surface * sy;
  sky(ctx, W, surface);
  strata(ctx, W, surface, H, [PROFILES[index].color, '#a97650', '#926344', '#79523d', '#614333', '#49372d']);
  const terrain = generateTerrain(SHOWCASE_SEED, index);
  for (const rock of terrain.rocks) pocket(ctx, rock.x * sx, rock.y * sy, rock.rx * sx, Math.max(3, rock.ry * sy), '#6d6a63', '#8f8b82');
  for (const p of terrain.pockets) pocket(ctx, p.x * sx, p.y * sy, p.rx * sx, p.ry * sy, '#241407', '#e9bc66');
}

export function drawCampaignPreview(canvas, index) {
  const ctx = canvas.getContext('2d'); if (!ctx) return;
  const W = canvas.width, H = canvas.height;
  const sx = W / RULES.width, sy = H / RULES.height;
  const surface = RULES.surface * sy;
  sky(ctx, W, surface);
  strata(ctx, W, surface, H, [REGIONS[index].color, '#a3805c', '#8a6a4c', '#71573f', '#59422f', '#453325']);
  const field = generateField(SHOWCASE_SEED, index);
  for (const obstacle of field.obstacles) {
    pocket(ctx, obstacle.x * sx, obstacle.y * sy, obstacle.rx * sx, Math.max(3, obstacle.ry * sy),
      obstacle.kind === 'ice' ? '#bcd8e2' : '#6d6a63', obstacle.kind === 'ice' ? '#e6f4f8' : '#8f8b82');
  }
  for (const p of field.pockets) {
    if (p.kind === 'relic') {
      ctx.save(); ctx.translate(p.x * sx, p.y * sy); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#f0c75e'; ctx.fillRect(-3.4, -3.4, 6.8, 6.8); ctx.restore();
    } else if (p.kind === 'gas') pocket(ctx, p.x * sx, p.y * sy, p.rx * sx, p.ry * sy, '#274d3a', '#7fc79b');
    else pocket(ctx, p.x * sx, p.y * sy, p.rx * sx, p.ry * sy, '#241407', '#e9bc66');
  }
}

// --- Montagem da página (só no navegador) -------------------------------------
function buildCard(card, root) {
  const article = document.createElement('article');
  article.className = 'map-card'; article.dataset.state = card.state;
  const canvas = document.createElement('canvas');
  canvas.width = 640; canvas.height = 360;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', `Prévia ilustrativa do terreno ${card.name}, gerada pelo gerador de terrenos do jogo.`);
  article.append(canvas);
  const body = document.createElement('div'); body.className = 'card-body';
  const head = document.createElement('div'); head.className = 'card-head';
  const title = document.createElement('h3'); title.textContent = card.name;
  const badge = document.createElement('span'); badge.className = 'badge'; badge.textContent = STATE_LABELS[card.state];
  head.append(title, badge);
  const subtitle = document.createElement('p'); subtitle.className = 'subtitle'; subtitle.textContent = card.subtitle;
  const description = document.createElement('p'); description.className = 'desc'; description.textContent = card.description;
  const meta = document.createElement('ul'); meta.className = 'meta';
  const goal = document.createElement('li');
  goal.textContent = `Dificuldade ${difficultyLabel(card.goal).toLowerCase()} · meta de lucro ${money(card.goal)}`;
  meta.append(goal);
  if (card.mode === 'campaign' && card.progress?.played > 0) {
    const played = document.createElement('li');
    played.textContent = `Seu progresso: ${card.progress.played} de ${card.progress.total} temporadas (missões) jogadas nesta região`;
    meta.append(played);
    if (card.progress.bestProfit !== null) {
      const best = document.createElement('li');
      best.textContent = `Melhor resultado na região: ${money(card.progress.bestProfit)}`;
      meta.append(best);
    }
  }
  for (const feature of card.features) { const li = document.createElement('li'); li.textContent = feature; meta.append(li); }
  body.append(head, subtitle, description, meta);
  const href = cardHref(root, card);
  if (href) {
    const link = document.createElement('a');
    link.className = 'play'; link.href = href; link.textContent = cardAction(card);
    link.setAttribute('aria-label', `${cardAction(card).replace(' →', '')}: ${card.name} (${STATE_LABELS[card.state].toLowerCase()})`);
    body.append(link);
  } else {
    const req = document.createElement('p');
    req.className = 'req'; req.textContent = `🔒 ${card.requirement}`;
    body.append(req);
  }
  article.append(body);
  requestAnimationFrame(() => {
    if (card.mode === 'quick') drawQuickPreview(canvas, card.index);
    else drawCampaignPreview(canvas, card.index);
  });
  return article;
}

if (typeof document !== 'undefined') {
  const boot = () => {
    // mapas.js mora em <base>/jogos/mapas.js; a raiz do site é um nível acima.
    const root = new URL('../', import.meta.url).pathname;
    let quick = { progress: null, activeProfile: null }, campaign = null;
    try { quick = readQuick(localStorage); campaign = readCampaign(localStorage); } catch { /* Sem armazenamento: estados iniciais. */ }
    const quickGrid = document.getElementById('quick-maps');
    const campaignGrid = document.getElementById('campaign-maps');
    if (quickGrid) quickGrid.replaceChildren(...quickMaps(quick.progress, quick.activeProfile).map(card => buildCard(card, root)));
    if (campaignGrid) campaignGrid.replaceChildren(...campaignMaps(campaign).map(card => buildCard(card, root)));
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
}
