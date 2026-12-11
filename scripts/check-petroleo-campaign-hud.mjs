// Suíte estrutural da HUD da campanha (Central de Operações): garante que a
// reorganização de apresentação mantém todas as ferramentas acessíveis —
// 5 categorias na barra inferior (Gás dentro do Mercado), 4 módulos da
// cidade, painel econômico, progressão e painel contextual — e que os
// preços exibidos batem com as regras atuais (config.js).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RULES } from '../public/jogos/petroleo/enterprise/config.js';

const astro = readFileSync('src/pages/jogos/petroleo/campanha.astro', 'utf8');
const app = readFileSync('public/jogos/petroleo/enterprise/app.js', 'utf8');
const css = readFileSync('public/jogos/petroleo/enterprise/style.css', 'utf8');

let passed = 0;
function test(name, run) { run(); passed++; console.log(`PASS ${name}`); }

test('HUD superior fixa com temporada, configurações web-only e salvamento real', () => {
  assert.ok(astro.includes('class="masthead hud-top"'));
  assert.ok(astro.includes('id="hud-season"') && astro.includes('id="save-state"'));
  assert.ok(/data-web-only[^>]*configuracoes/.test(astro), 'configurações marcadas como só-web');
  assert.ok(css.includes('.masthead.hud-top{position:sticky'));
  assert.ok(app.includes("text('hud-season'"));
});

test('painel econômico recolhível com os cinco indicadores reais', () => {
  for (const id of ['wealth', 'debt', 'shares', 'econ-reserved', 'econ-result', 'econ-toggle', 'econ-body'])
    assert.ok(astro.includes(`id="${id}"`), `id ${id} presente`);
  assert.ok(app.includes('function renderEcon(') && app.includes("renderEcon('CAPITAL RESERVADO P/ OPERAÇÃO'"));
  assert.ok(app.includes("renderEcon('CAPITAL DA OPERAÇÃO'"), 'painel também atualiza na operação');
  assert.ok(app.includes("classList.toggle('econ-alert', c.debt > 0)"), 'dívida em alerta só quando existe');
});

test('progressão de 10 temporadas renderizada do estado real', () => {
  assert.ok(astro.includes('id="season-track"'));
  assert.ok(app.includes('function renderSeasonTrack()'));
  assert.ok(app.includes('Array.from({ length: RULES.seasons }'));
  assert.ok(app.includes("state === 'done'") && app.includes("state === 'current'"));
});

test('cidade em 4 módulos, um visível por vez, sem perder controles', () => {
  for (const module of ['prefeitura', 'oficina', 'bolsa', 'banco']) {
    assert.ok(astro.includes(`data-town-module="${module}"`), `aba ${module}`);
    assert.ok(astro.includes(`data-module-panel="${module}"`), `painel ${module}`);
  }
  for (const id of ['plots', 'auction', 'bid', 'finish-auction', 'difficulty', 'guide-enabled', 'launch',
    'technologies', 'shares-auction', 'rivals', 'borrow', 'repay', 'season-history'])
    assert.ok(astro.includes(`id="${id}"`), `controle ${id} preservado`);
  assert.ok(app.includes('function setTownModule('));
  assert.ok(app.includes("setTownModule('prefeitura')"), 'leilão aberto aparece na Prefeitura');
});

test('barra inferior com 5 categorias e Gás dentro do Mercado, sem ferramenta perdida', () => {
  for (const panel of ['explore', 'network', 'fleet', 'market', 'goals'])
    assert.ok(astro.includes(`data-panel="${panel}"`), `categoria ${panel}`);
  assert.ok(!astro.includes('data-panel="gas"'), 'sem aba Gás separada');
  const market = astro.indexOf('id="panel-market"');
  const gas = astro.indexOf('id="gas-list"');
  const goals = astro.indexOf('id="panel-goals"');
  assert.ok(market < gas && gas < goals, 'seção de gás dentro do painel Mercado');
  for (const tool of ['scan', 'prospector', 'probe', 'rig', 'pipe', 'tank', 'gas'])
    assert.ok(astro.includes(`data-tool="${tool}"`), `ferramenta ${tool} preservada`);
  for (const id of ['scan-radius', 'discoveries', 'pipe-source', 'route-mode', 'network-list',
    'buy-truck', 'fleet-list', 'market-list', 'contract-list', 'gas-side', 'gas-list', 'goals-list',
    'pause-operation', 'end-operation', 'confirm-action', 'cancel-action', 'undo-route'])
    assert.ok(astro.includes(`id="${id}"`), `controle ${id} preservado`);
  assert.ok(app.includes("panel === 'gas' ? 'market'"), 'guia/seleção de gás caem no Mercado');
  assert.ok(app.includes('sheet-closed'), 'folha inferior recolhível');
});

test('painel contextual único com fontes reais de dados', () => {
  assert.ok(astro.includes('id="context-panel"') && astro.includes('id="context-close"'));
  for (const kind of ['rig', 'tank', 'edge', 'node', 'truck', 'pocket', 'contract', 'gasline'])
    assert.ok(app.includes(`ctx.kind === '${kind}'`), `contexto ${kind}`);
  assert.ok(app.includes('networkDiagnostics(o)') && app.includes('deliveryEstimate(o, t)'));
});

test('manual reorganizado nos 10 passos com preços das regras atuais', () => {
  const steps = astro.match(/<li><h3>\d+ ·/g) ?? [];
  assert.equal(steps.length, 10, 'dez passos no manual');
  assert.ok(astro.includes(`Torre · $ ${RULES.rigCost}`), 'preço da torre bate com RULES');
  assert.ok(astro.includes(`Tanque · $ ${RULES.tankCost}`), 'preço do tanque bate com RULES');
  assert.ok(astro.includes(`Prospector · $ ${RULES.prospectorCost}`));
  assert.ok(astro.includes(`Sonda · $ ${RULES.probeCost}`));
  assert.ok(astro.includes(`$ ${RULES.gasCost}`), 'preço da linha de gás bate com RULES');
});

test('mobile-first, áreas seguras e movimento reduzido na camada nova', () => {
  assert.ok(css.includes('env(safe-area-inset-bottom'));
  assert.ok(css.includes('body.reduced-motion'));
  assert.ok(css.includes('@media(orientation:landscape) and (max-height:500px)'));
  assert.ok(app.includes("localStorage.getItem('ouro-subsolo-reduced-motion-v1')"));
});

test('duas telas: cidade inicial compacta com botão Jogar de estado real', () => {
  assert.ok(astro.includes('<body data-screen="cidade">'), 'página abre na cidade');
  assert.ok(astro.includes('id="play-operation"') && astro.includes('id="play-bar"'));
  assert.ok(css.includes('.play-bar{position:sticky;bottom:0'), 'Jogar fixo no rodapé da cidade');
  assert.ok(css.includes('.play-button{flex:1;min-height:62px'), 'botão primário grande');
  assert.ok(app.includes('function updatePlayButton()'));
  for (const label of ['▶ Continuar operação', '▶ Jogar operação', '▶ Jogar — arrende um terreno', '▶ Jogar — conclua o leilão', '▶ Ver resultado da operação'])
    assert.ok(app.includes(label), `estado do Jogar: ${label}`);
  assert.ok(app.includes("setTownModule('prefeitura')"), 'sem terreno, Jogar guia à Prefeitura');
  assert.ok(app.includes('function startOperation()'), 'Jogar e launch compartilham o início');
  // Ações secundárias baixas, sem grade de botões gigantes
  assert.ok(css.includes('.header-actions button,.header-actions .header-link{min-height:40px'));
  assert.ok(astro.includes('>← Menu</a>') && astro.includes('aria-label="Campanhas e saves">Saves</button>'));
});

test('gameplay em tela cheia: faixa fina, zoom fora do canvas, campo dominante', () => {
  assert.ok(astro.includes('class="game-bar"') && astro.includes('id="back-town"'));
  const gameBar = astro.indexOf('class="game-bar"');
  const zoom = astro.indexOf('id="zoom-in"');
  const canvas = astro.indexOf('id="enterprise-canvas"');
  assert.ok(gameBar < zoom && zoom < canvas, 'zoom integrado à faixa superior, não sobre o campo');
  assert.ok(!astro.includes('operation-header') && !astro.includes('operation-ledger'), 'sem cabeçalho grande nem ledger empilhado');
  for (const id of ['operation-cash', 'operation-time', 'operation-oil', 'operation-loss', 'operation-state', 'pause-operation', 'end-operation'])
    assert.ok(astro.includes(`id="${id}"`), `indicador ${id} na faixa fina`);
  assert.ok(css.includes('body[data-screen="operacao"]{height:100dvh;overflow:hidden}'));
  assert.ok(css.includes('#operation{height:100vh;height:100dvh;display:flex;flex-direction:column}'));
  assert.ok(css.includes('.field{flex:1;min-height:0;height:auto'), 'campo ocupa o espaço restante');
  assert.ok(css.includes('.game-bar .camera-tools{position:static'), 'zoom não flutua sobre o campo');
  assert.ok(app.includes("document.body.dataset.screen = inGame ? 'operacao' : 'cidade'"));
  assert.ok(app.includes("$('econ-panel').hidden = inGame"), 'painel econômico fora da gameplay');
  assert.ok(app.includes("document.querySelector('.masthead').hidden = inGame"), 'cabeçalho fora da gameplay');
});

test('fluxo Jogar → gameplay → cidade pausa e preserva a operação', () => {
  assert.ok(app.includes("screen = 'operacao'; showScreen(); save();"), 'iniciar entra direto na gameplay');
  assert.ok(app.includes("if (operation) { setScreen('operacao'); return; }"), 'Jogar retoma operação existente');
  assert.ok(app.includes('function backToTown() { if (operation && !operation.ended) pause();'), 'voltar à cidade pausa');
  assert.ok(app.includes("$('back-town').addEventListener('click', backToTown)"));
  assert.ok(app.includes("event.key === 'Escape' && screen === 'operacao'"), 'Escape volta à cidade');
  assert.ok(app.includes("if (screen === 'operacao') { backToTown(); return true; }"), 'voltar do Android retorna à cidade');
  assert.ok(app.includes("screen = 'cidade';"), 'load sempre abre na cidade');
  assert.ok(app.includes('renderer.resize(); updateHUD(); renderPanels(true);'), 'canvas recalcula ao entrar na gameplay');
  assert.ok(app.includes('sheet-closed'), 'folha fecha e libera o campo');
});

test('setup de apresentação fora de restoreBackup (regressão dos prints)', () => {
  const restore = app.slice(app.indexOf('function restoreBackup()'), app.indexOf('// Setup de apresentação'));
  assert.ok(!restore.includes('econ-toggle'), 'listener do painel econômico não está preso no restore');
  assert.ok(app.includes("if (innerWidth <= 860) { $('econ-body').hidden = true;"), 'painel econômico recolhido no celular ao abrir');
  assert.ok(app.includes("$('sheet-close').addEventListener('click', () => setSheet(false));"));
  assert.ok(app.includes("$('context-close').addEventListener('click', () => selectContext(null));"));
});

console.log(`${passed} campaign HUD suites passed.`);
