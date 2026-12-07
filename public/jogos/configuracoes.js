// Configurações centralizadas do Ouro do Subsolo (Fase 8 da evolução).
//
// Este módulo vive fora de public/jogos/petroleo/ de propósito: ele é só da
// web (hub/configurações) e não entra nos pacotes YouTube Playables nem no
// APK, que copiam as pastas do jogo.
//
// Regra dura (prompt master): nenhum controle sem efeito real. Esta tela só
// mexe no que os jogos realmente leem, gravando NAS MESMAS CHAVES de hoje:
// - Som/música da partida rápida: settings {sound, music} do envelope v2
//   (o jogo relê a cada abertura; gravar preserva partida e progresso).
// - Idioma da partida rápida: chave ouro-subsolo-language-v1, lida por
//   modules/platform.js fora do ambiente hospedado (no YouTube vale o
//   idioma do próprio YouTube). A campanha só existe em pt-BR.
// - Movimento reduzido forçado: chave ouro-subsolo-reduced-motion-v1, lida
//   pelos dois renderers além da preferência do sistema operacional.
// - Tela cheia: Fullscreen API, ação imediata, sem armazenamento.
// Volumes 0–100, qualidade gráfica, vibração e mira deslocada existem apenas
// no diálogo "Som e controles" do aplicativo Android (chave
// ouro-mobile-settings-v1, lida só com Capacitor presente) — por isso NÃO
// aparecem aqui: na web, ninguém os leria.
import { decodeSave, encodeSave } from './petroleo/modules/persistence.js';
import { createProgress } from './petroleo/modules/simulation.js';

export const QUICK_SAVE_KEY = 'ouro-subsolo-save-v2';
export const LANGUAGE_KEY = 'ouro-subsolo-language-v1';
export const REDUCED_MOTION_KEY = 'ouro-subsolo-reduced-motion-v1';
export const LANGUAGES = Object.freeze(['pt-BR', 'en']);

// --- Som e música da partida rápida (envelope v2) ------------------------------
export function readQuickSettings(storage) {
  try {
    const raw = storage.getItem(QUICK_SAVE_KEY);
    if (!raw) return { sound: false, music: true };
    const saved = decodeSave(raw);
    return { sound: !!saved.settings.sound, music: saved.settings.music !== false };
  } catch { return { sound: false, music: true }; }
}

export function writeQuickSettings(storage, settings) {
  try {
    const raw = storage.getItem(QUICK_SAVE_KEY);
    const saved = raw ? decodeSave(raw) : { game: null, progress: createProgress(), invalid: false };
    // Save inválido/antigo: o próprio jogo o ignora e recomeça do progresso
    // padrão ao salvar; aqui fazemos o mesmo, sem tocar num save válido.
    const game = saved.invalid ? null : saved.game;
    const progress = saved.invalid ? createProgress() : saved.progress;
    const clean = { sound: !!settings.sound, music: settings.music !== false };
    storage.setItem(QUICK_SAVE_KEY, encodeSave(game, progress, clean));
    return true;
  } catch { return false; }
}

// --- Idioma (partida rápida) ------------------------------------------------------
export function readLanguage(storage) {
  try {
    const value = storage.getItem(LANGUAGE_KEY);
    return LANGUAGES.includes(value) ? value : 'pt-BR';
  } catch { return 'pt-BR'; }
}

export function writeLanguage(storage, language) {
  if (!LANGUAGES.includes(language)) return false;
  try { storage.setItem(LANGUAGE_KEY, language); return true; } catch { return false; }
}

// --- Movimento reduzido forçado -----------------------------------------------------
export function readReducedMotion(storage) {
  try { return storage.getItem(REDUCED_MOTION_KEY) === 'true'; } catch { return false; }
}

export function writeReducedMotion(storage, forced) {
  try {
    if (forced) storage.setItem(REDUCED_MOTION_KEY, 'true');
    else storage.removeItem(REDUCED_MOTION_KEY);
    return true;
  } catch { return false; }
}

// --- Montagem da página (só no navegador) --------------------------------------------
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function toggleRow(labelText, hintText, checked, onChange) {
  const label = el('label', 'setting-row');
  const texts = el('span', 'setting-texts');
  texts.append(el('strong', '', labelText), el('small', '', hintText));
  const input = document.createElement('input');
  input.type = 'checkbox'; input.checked = checked;
  input.setAttribute('aria-label', labelText);
  input.addEventListener('change', () => onChange(input.checked));
  label.append(texts, input);
  return { label, input };
}

function renderSettings(root) {
  root.replaceChildren();
  const status = el('p', 'note'); status.setAttribute('role', 'status');
  const report = ok => { status.textContent = ok ? 'Preferência salva neste aparelho.' : 'Não foi possível salvar (armazenamento indisponível neste navegador).'; };

  let quick = { sound: false, music: true };
  try { quick = readQuickSettings(localStorage); } catch { /* padrões */ }
  const sound = toggleRow('Efeitos sonoros', 'Partida rápida: sons de sondagem, perfuração, vendas e avisos.', quick.sound,
    checked => { quick = { ...quick, sound: checked }; report(writeQuickSettings(localStorage, quick)); });
  const music = toggleRow('Música', 'Partida rápida: trilha country/folk sintetizada no navegador.', quick.music,
    checked => { quick = { ...quick, music: checked }; report(writeQuickSettings(localStorage, quick)); });
  const audioSection = el('section', 'settings-group');
  audioSection.append(el('h2', '', 'Som — partida rápida'), sound.label, music.label,
    el('p', 'note', 'A campanha empresarial não tem trilha nem efeitos na versão web.'));
  root.append(audioSection);

  const langSection = el('section', 'settings-group');
  langSection.append(el('h2', '', 'Idioma'));
  const langLabel = el('label', 'setting-row');
  const langTexts = el('span', 'setting-texts');
  langTexts.append(el('strong', '', 'Idioma da partida rápida'), el('small', '', 'A campanha empresarial está disponível apenas em português. No YouTube Playables, vale o idioma do YouTube.'));
  const select = document.createElement('select');
  select.setAttribute('aria-label', 'Idioma da partida rápida');
  for (const [value, text] of [['pt-BR', 'Português (Brasil)'], ['en', 'English']]) {
    const option = document.createElement('option');
    option.value = value; option.textContent = text;
    select.append(option);
  }
  try { select.value = readLanguage(localStorage); } catch { select.value = 'pt-BR'; }
  select.addEventListener('change', () => report(writeLanguage(localStorage, select.value)));
  langLabel.append(langTexts, select);
  langSection.append(langLabel);
  root.append(langSection);

  let reduced = false;
  try { reduced = readReducedMotion(localStorage); } catch { /* padrão */ }
  const motion = toggleRow('Reduzir movimento', 'Desliga as animações decorativas dos dois modos, além da preferência do sistema operacional.', reduced,
    checked => report(writeReducedMotion(localStorage, checked)));
  const accessSection = el('section', 'settings-group');
  accessSection.append(el('h2', '', 'Acessibilidade'), motion.label);
  root.append(accessSection);

  const screenSection = el('section', 'settings-group');
  screenSection.append(el('h2', '', 'Tela'));
  const fsButton = el('button', 'play', 'Entrar em tela cheia');
  fsButton.type = 'button';
  const syncFsLabel = () => { fsButton.textContent = document.fullscreenElement ? 'Sair da tela cheia' : 'Entrar em tela cheia'; };
  fsButton.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { status.textContent = 'Tela cheia não está disponível neste navegador.'; }
    syncFsLabel();
  });
  document.addEventListener('fullscreenchange', syncFsLabel);
  screenSection.append(fsButton);
  root.append(screenSection);

  root.append(el('p', 'note', 'No aplicativo Android, volumes de música/efeitos, qualidade gráfica, vibração e mira deslocada ficam no diálogo “Som e controles” dentro do jogo — essas preferências só existem lá, por isso não aparecem nesta tela.'));
  root.append(status);
}

if (typeof document !== 'undefined') {
  const boot = () => {
    const rootEl = document.getElementById('settings-root');
    if (rootEl) renderSettings(rootEl);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
}
