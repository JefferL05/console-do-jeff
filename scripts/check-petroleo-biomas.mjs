// Suíte dos biomas visuais da campanha (corte geológico lateral): cada
// região tem identidade completa, a decoração subterrânea é determinística
// por semente (mesmo lote, mesmo desenho; lote novo, desenho novo), a
// superfície é estável por região e nada disso toca nas reservas ou nas
// regras — a decoração mora no fundo em cache, atrás do que é jogável.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RULES, REGIONS } from '../public/jogos/petroleo/enterprise/config.js';
import { BIOMES, biomeFor, strataWaves, undergroundDecor, surfaceFeatures, strataSpeckles }
  from '../public/jogos/petroleo/enterprise/biomes.js';
import { generateField } from '../public/jogos/petroleo/enterprise/exploration.js';

let passed = 0;
function test(name, run) { run(); passed++; console.log(`PASS ${name}`); }
const hex = /^#[0-9a-f]{6}$/i;

test('cada região tem um bioma completo, alinhado com REGIONS', () => {
  assert.equal(BIOMES.length, REGIONS.length);
  assert.equal(new Set(BIOMES.map(b => b.id)).size, BIOMES.length, 'ids únicos');
  BIOMES.forEach((biome, region) => {
    assert.equal(biomeFor(region), biome);
    assert.equal(biome.sky.length, 2);
    assert.equal(biome.horizon.length, 3);
    assert.ok(biome.strata.length >= 6, 'estratos suficientes para o corte');
    for (const color of [...biome.sky, ...biome.horizon, ...biome.strata,
      biome.sun, biome.surface, biome.groundLine, biome.speckle, biome.rock, biome.rockLight])
      assert.match(color, hex, `${biome.id}: cor válida ${color}`);
    assert.ok(['hills', 'cedars', 'canyon', 'plateau', 'snowpeaks'].includes(biome.feature));
    for (const count of Object.values(biome.decor)) assert.ok(Number.isInteger(count) && count >= 0);
  });
  // Identidades pedidas: floresta só no Cedro, neve/gelo só na Fronteira.
  assert.equal(BIOMES[1].feature, 'cedars');
  assert.ok(BIOMES[1].decor.roots > 0 && BIOMES.every((b, i) => i === 1 || b.decor.roots === 0));
  assert.equal(BIOMES[4].feature, 'snowpeaks');
  assert.ok(BIOMES[4].decor.iceVeins > 0 && BIOMES.every((b, i) => i === 4 || b.decor.iceVeins === 0));
});

test('nomes, ordem, metas e flags das regiões não mudaram', () => {
  assert.deepEqual(REGIONS.map(r => [r.name, r.goal, r.rock, r.gas, r.ice]), [
    ['Vale Dourado', 800, false, false, false],
    ['Bacia do Cedro', 1800, false, false, false],
    ['Serra de Cobre', 2600, true, false, false],
    ['Planalto do Gás', 3400, true, true, false],
    ['Fronteira Gelada', 4200, true, true, true],
  ]);
});

test('decoração determinística por semente e diferente entre lotes e regiões', () => {
  for (let region = 0; region < 5; region++) {
    assert.deepEqual(undergroundDecor(123456, region), undergroundDecor(123456, region), 'mesma semente, mesmo corte');
    assert.notDeepEqual(undergroundDecor(123456, region), undergroundDecor(654321, region), 'semente nova, corte novo');
  }
  assert.notDeepEqual(undergroundDecor(42, 0), undergroundDecor(42, 1), 'biomas desenham diferente');
  assert.deepEqual(strataWaves(777), strataWaves(777));
  assert.notDeepEqual(strataWaves(777), strataWaves(778), 'fronteiras dos estratos variam por lote');
  assert.deepEqual(strataSpeckles(777, 2), strataSpeckles(777, 2));
});

test('superfície estável por região, independente do lote', () => {
  for (let region = 0; region < 5; region++) {
    assert.deepEqual(surfaceFeatures(region), surfaceFeatures(region));
    for (const feature of surfaceFeatures(region))
      assert.ok(feature.x > 0 && feature.x < RULES.width && feature.size > 0);
  }
  const kinds = region => new Set(surfaceFeatures(region).map(f => f.kind));
  assert.ok(kinds(1).has('cedar') && kinds(2).has('mesa') && kinds(4).has('peak'));
});

test('decoração dentro do campo, abaixo da superfície e menor que uma bolsa', () => {
  for (let region = 0; region < 5; region++) for (const seed of [1, 2026, 987654321]) {
    for (const item of undergroundDecor(seed, region)) {
      assert.ok(item.x >= 0 && item.x <= RULES.width, 'x dentro do campo');
      assert.ok(item.y >= RULES.surface && item.y <= RULES.height, 'y no subsolo');
      // Bolsas têm rx >= 25: nada decorativo pode se passar por reserva.
      if (item.kind !== 'root') assert.ok(item.rx < 25, `${item.kind} menor que bolsa`);
      if (item.kind === 'cavity') assert.ok(item.rx <= 16, 'cavidade discreta, sem contorno de bolsa');
    }
    for (const grain of strataSpeckles(seed, region))
      assert.ok(grain.x >= 0 && grain.x <= RULES.width && grain.y > RULES.surface && grain.y <= RULES.height);
  }
});

test('decoração não altera reservas nem vaza as ocultas', () => {
  for (let region = 0; region < 5; region++) for (const seed of [7, 424242]) {
    const before = generateField(seed, region);
    undergroundDecor(seed, region); strataWaves(seed); strataSpeckles(seed, region);
    assert.deepEqual(generateField(seed, region), before, 'campo idêntico com ou sem decoração');
  }
  const biomes = readFileSync('public/jogos/petroleo/enterprise/biomes.js', 'utf8');
  assert.ok(!/pockets|simulation|persistence/.test(biomes.replace(/\/\/[^\n]*/g, '')),
    'biomes.js não lê bolsas nem estado da simulação');
});

test('renderer desenha o fundo em cache, em camadas, atrás das reservas', () => {
  const renderer = readFileSync('public/jogos/petroleo/enterprise/renderer.js', 'utf8');
  assert.ok(renderer.includes('this.backdrop(operation.region, operation.seed)'), 'fundo chaveado por região e semente');
  assert.ok(renderer.includes('if (key === this.backdropKey) return;'), 'cache: redesenha só quando muda');
  const layers = ['1) Céu e sol', '2) Horizonte', '3) Estratos', '4) Decoração subterrânea', '5) Superfície']
    .map(marker => renderer.indexOf(marker));
  assert.ok(layers.every((at, i) => at >= 0 && (i === 0 || at > layers[i - 1])), 'camadas na ordem do corte geológico');
  assert.ok(renderer.indexOf('drawImage(this.background') < renderer.indexOf('for (const p of operation.pockets)'),
    'fundo (com a decoração) desenhado antes das reservas');
  assert.ok(renderer.includes("getItem('ouro-subsolo-reduced-motion-v1')"), 'movimento reduzido preservado');
});

console.log(`\n${passed} biome suites passed.`);
