// Biomas visuais da campanha: identidade de cada região em corte geológico
// lateral (superfície + subsolo), tudo desenhado por código no Canvas —
// nenhum asset externo. Este módulo é só apresentação: define paletas e
// gera a decoração procedural determinística do subsolo a partir da
// semente do terreno. Ele nunca lê nem escreve o estado da simulação;
// reservas, colisões, scanner e economia vivem nos módulos de regra.
//
// Referência de arte aprovada pelo Jefferson: folha de sprites de terreno
// e geologia gerada por ele (superfícies em corte lateral, texturas de
// subsolo, bolsas pretas brilhantes de borda dourada, rochas angulares e
// caverna). A folha NÃO é embutida como asset — o fundo dela é degradê
// sem transparência real e o jogo é 100% desenhado por código; ela guia
// paletas e elementos, que são redesenhados aqui e no renderer.
//
// A superfície e o horizonte são estáveis por região (a identidade do
// lugar); o subsolo varia por semente (estratos, pedras, cavidades,
// raízes e veios), então o mesmo bioma nunca desenha o mesmo corte.
// A decoração é gerada SEM olhar as bolsas: ela mora no fundo em cache,
// atrás das reservas, e por não reagir à posição delas também não vaza
// onde estão as reservas ainda ocultas.
import { RULES } from './config.js';
import { seededRandom } from '../modules/terrain.js';

// Um item por região, na mesma ordem de REGIONS (config.js). Nomes, metas
// e flags rock/gas/ice das regiões não mudam — aqui só mora o visual.
// Um bioma futuro é um item novo nesta lista, sem reescrever o desenho.
export const BIOMES = [
  {
    id: 'vale-dourado', feature: 'hills',
    sky: ['#7fa8a4', '#f6d69e'], sun: '#ffedb8', sunX: 760, sunY: 38,
    horizon: ['#a8a37e', '#8b9574', '#6d8263'],
    surface: '#8a7a4e', groundLine: '#f0d69a',
    strata: ['#b98a58', '#a17752', '#8f674a', '#7d5841', '#6b4e3b', '#594233', '#46372e'],
    speckle: '#f1ca8d', rock: '#5d5a4a', rockLight: '#9a9678',
    decor: { stones: 46, cavities: 7, roots: 0, iceVeins: 0, shrubs: 9, caves: 1 },
  },
  {
    id: 'floresta-de-cedros', feature: 'cedars',
    sky: ['#6f9d97', '#d8dcab'], sun: '#fdf0c0', sunX: 720, sunY: 34,
    horizon: ['#7d9c7d', '#5d8264', '#40644d'],
    surface: '#5f7a45', groundLine: '#cfe0a0',
    strata: ['#8a6a48', '#7a5a3e', '#6b4c36', '#5c4030', '#4e3629', '#402c22', '#33241c'],
    speckle: '#d8c08a', rock: '#4c5548', rockLight: '#8b9780',
    decor: { stones: 34, cavities: 6, roots: 26, iceVeins: 0, shrubs: 14, caves: 0 },
  },
  {
    id: 'canion-rochoso', feature: 'canyon',
    sky: ['#9a8fa0', '#f0c493'], sun: '#ffe9b0', sunX: 800, sunY: 36,
    horizon: ['#b08a6d', '#9a7156', '#7c5741'],
    surface: '#9c6b4a', groundLine: '#f2cf9c',
    strata: ['#a5714f', '#96593c', '#874e34', '#77452e', '#663c28', '#553322', '#442a1d'],
    speckle: '#f5c98f', rock: '#5e4636', rockLight: '#b08a68',
    decor: { stones: 72, cavities: 9, roots: 0, iceVeins: 0, shrubs: 5, caves: 1 },
  },
  {
    id: 'planalto-arido', feature: 'plateau',
    sky: ['#a89a8c', '#f5d8a4'], sun: '#fff0bc', sunX: 770, sunY: 32,
    horizon: ['#bfa87e', '#a98f64', '#8c7350'],
    surface: '#a8895c', groundLine: '#f4dcab',
    strata: ['#b08d5c', '#a07c50', '#8f6d45', '#7e5f3c', '#6c5134', '#5a442c', '#493824'],
    speckle: '#f7e0ae', rock: '#655741', rockLight: '#a8946c',
    decor: { stones: 56, cavities: 8, roots: 0, iceVeins: 0, shrubs: 7, caves: 1 },
  },
  {
    id: 'montanhas-geladas', feature: 'snowpeaks',
    sky: ['#5d879c', '#e6f0e2'], sun: '#f4f6e4', sunX: 730, sunY: 36,
    horizon: ['#b9cfd2', '#93b2ba', '#71909c'],
    surface: '#dfe9e2', groundLine: '#ffffff',
    strata: ['#8d7a5e', '#7d6a50', '#6e5c46', '#5f4f3d', '#514334', '#44382c', '#372e25'],
    speckle: '#e8f0e4', rock: '#5c6a68', rockLight: '#a9c4c4',
    decor: { stones: 40, cavities: 6, roots: 0, iceVeins: 30, shrubs: 4, caves: 0 },
  },
];

export const biomeFor = region => BIOMES[region] ?? BIOMES[0];

// Ondulação das fronteiras entre estratos: fase e amplitude por camada,
// derivadas da semente — o corte geológico muda de lote para lote.
export function strataWaves(seed, layers = 7) {
  const random = seededRandom((seed ^ 0x51ab3c9d) >>> 0);
  return Array.from({ length: layers }, (_, layer) => ({
    phase: random() * Math.PI * 2,
    amplitude: layer === 0 ? 0 : 5 + random() * 7,
    frequency: 1 / (70 + random() * 60),
  }));
}

// Decoração subterrânea determinística: mesma semente, mesmo desenho;
// sementes diferentes, cortes diferentes. Itens pequenos e sem contorno
// dourado para nunca se confundirem com uma bolsa de petróleo (rx >= 25).
export function undergroundDecor(seed, region) {
  const biome = biomeFor(region);
  const random = seededRandom((seed ^ 0x9e3779b9 ^ Math.imul(region + 1, 0x85ebca6b)) >>> 0);
  const items = [];
  const place = (kind, count, size) => {
    for (let i = 0; i < count; i++) {
      const rx = size[0] + random() * (size[1] - size[0]);
      items.push({
        kind,
        x: 14 + random() * (RULES.width - 28),
        y: RULES.surface + 26 + random() * (RULES.height - RULES.surface - 52),
        rx, ry: rx * (0.45 + random() * 0.4),
        angle: random() * Math.PI,
        tone: random(),
      });
    }
  };
  place('stone', biome.decor.stones, [3, 9]);
  place('cavity', biome.decor.cavities, [7, 16]);
  // Raízes descem da superfície: nascem no topo do subsolo e afinam.
  for (let i = 0; i < biome.decor.roots; i++) {
    items.push({
      kind: 'root',
      x: 20 + random() * (RULES.width - 40),
      y: RULES.surface + 2,
      rx: 10 + random() * 26, ry: 34 + random() * 80,
      angle: (random() - 0.5) * 0.7, tone: random(),
    });
  }
  place('ice-vein', biome.decor.iceVeins, [8, 22]);
  place('cave', biome.decor.caves, [15, 20]);
  return items;
}

// Elementos de superfície estáveis por região (a identidade do lugar não
// muda com o lote): posições fixas derivadas só do bioma.
export function surfaceFeatures(region) {
  const biome = biomeFor(region);
  const random = seededRandom(0x2f6e2b1 ^ Math.imul(region + 1, 7919));
  const features = [];
  const spread = (kind, count, size) => {
    for (let i = 0; i < count; i++) {
      features.push({
        kind,
        x: 46 + (RULES.width - 92) * (count === 1 ? 0.5 : i / (count - 1)) + (random() - 0.5) * 34,
        size: size[0] + random() * (size[1] - size[0]),
        tone: random(),
      });
    }
  };
  if (biome.feature === 'cedars') { spread('cedar', 9, [0.8, 1.25]); spread('round-tree', 3, [0.9, 1.3]); }
  if (biome.feature === 'canyon') { spread('mesa', 3, [0.85, 1.3]); spread('spire', 6, [0.7, 1.4]); }
  if (biome.feature === 'plateau') { spread('mesa', 3, [0.7, 1.05]); spread('cactus', 5, [0.7, 1.35]); }
  if (biome.feature === 'hills') spread('cactus', 2, [0.55, 0.8]);
  if (biome.feature === 'snowpeaks') { spread('peak', 5, [0.8, 1.35]); spread('snow-pine', 8, [0.75, 1.2]); }
  spread('shrub', biome.decor.shrubs, [0.7, 1.3]);
  spread('surface-rock', biome.feature === 'canyon' ? 10 : 6, [0.6, 1.4]);
  return features;
}

// Textura dos estratos: grãos determinísticos por camada, sem emenda —
// são pontos, não um ladrilho repetido.
export function strataSpeckles(seed, region, count = 420) {
  const random = seededRandom((seed ^ 0x27d4eb2f ^ Math.imul(region + 1, 104729)) >>> 0);
  return Array.from({ length: count }, () => ({
    x: random() * RULES.width,
    y: RULES.surface + 6 + random() * (RULES.height - RULES.surface - 12),
    w: 1 + random() * 2.4,
    alpha: 0.05 + random() * 0.13,
  }));
}
