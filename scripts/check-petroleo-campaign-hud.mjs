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
  assert.ok(css.includes('.operation-controls{position:sticky;bottom:0'));
  assert.ok(css.includes('body.reduced-motion'));
  assert.ok(css.includes('@media(orientation:landscape) and (max-height:500px)'));
  assert.ok(app.includes("localStorage.getItem('ouro-subsolo-reduced-motion-v1')"));
});

console.log(`${passed} campaign HUD suites passed.`);
