import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const base = process.env.GH_PAGES === 'true' ? '/console-do-jeff/' : '/';
const read = path => readFileSync(join('dist', path), 'utf8');
const pages = readdirSync('dist', { recursive: true }).filter(path => path.endsWith('.html'));
const posts = JSON.parse(read('search-index.json'));
const failures = [];

for (const page of pages) {
  const html = read(page);
  const isGame = page.replaceAll('\\', '/') === 'jogos/petroleo/index.html';
  const isCampaign = page.replaceAll('\\', '/') === 'jogos/petroleo/campanha/index.html';
  const isHub = page.replaceAll('\\', '/') === 'jogos/index.html';
  const isMaps = page.replaceAll('\\', '/') === 'jogos/mapas/index.html';
  const isProfile = page.replaceAll('\\', '/') === 'jogos/perfil/index.html';
  const isAchievements = page.replaceAll('\\', '/') === 'jogos/conquistas/index.html';
  const isSettings = page.replaceAll('\\', '/') === 'jogos/configuracoes/index.html';
  if (isHub) {
    assert.ok(html.includes(`href="${base}jogos/petroleo/?jogar=1"`) && html.includes(`href="${base}jogos/petroleo/campanha/"`) && html.includes(`href="${base}jogos/mapas/"`) && html.includes(`href="${base}jogos/perfil/"`) && html.includes(`href="${base}jogos/conquistas/"`) && html.includes(`href="${base}jogos/configuracoes/"`) && html.includes('id="creditos"'), `Menu principal do jogo incompleto: ${page}`);
    // HUD mobile: herói, botão principal, status real, cards e módulo hub.js.
    assert.ok(html.includes(`src="${base}jogos/hub.js"`) && html.includes('data-hub-status') && html.includes('data-hub-primary-label') && html.includes('data-hub-profile-chip') && html.includes('Cada terreno esconde uma oportunidade. Cada decisão constrói seu império.') && html.includes('data-hub-card="campanha"') && html.includes('data-hub-card="mapas"') && html.includes('data-hub-card="perfil"') && html.includes('data-hub-card="conquistas"') && html.includes(`href="${base}"`), `HUD da tela inicial incompleta: ${page}`);
  } else if (isProfile) {
    assert.ok(html.includes(`src="${base}jogos/perfil.js"`) && html.includes('id="profile-root"') && html.includes(`href="${base}jogos/"`), `Tela de perfil incompleta: ${page}`);
  } else if (isAchievements) {
    assert.ok(html.includes(`src="${base}jogos/perfil.js"`) && html.includes('id="achievements-root"') && html.includes(`href="${base}jogos/"`), `Tela de conquistas incompleta: ${page}`);
  } else if (isSettings) {
    assert.ok(html.includes(`src="${base}jogos/configuracoes.js"`) && html.includes('id="settings-root"') && html.includes(`href="${base}jogos/"`), `Tela de configurações incompleta: ${page}`);
  } else if (isMaps) {
    assert.ok(html.includes(`src="${base}jogos/mapas.js"`) && html.includes('id="quick-maps"') && html.includes('id="campaign-maps"') && html.includes(`href="${base}jogos/"`), `Tela de mapas incompleta: ${page}`);
  } else if (isCampaign) {
    assert.ok(html.includes('id="enterprise-canvas"') && html.includes(`${base}jogos/petroleo/enterprise/app.js`), `Entrada da campanha ausente: ${page}`);
    // HUD da campanha: barra fixa, painel econômico, progressão, módulos da
    // cidade e barra inferior da operação com as 5 categorias (Gás no Mercado).
    assert.ok(html.includes('id="hud-season"') && html.includes('id="save-state"') && html.includes(`href="${base}jogos/configuracoes/"`) && html.includes('id="econ-body"') && html.includes('id="econ-reserved"') && html.includes('id="econ-result"') && html.includes('id="season-track"'), `HUD superior/painel econômico da campanha incompletos: ${page}`);
    assert.ok(['prefeitura', 'oficina', 'bolsa', 'banco'].every(m => html.includes(`data-town-module="${m}"`) && html.includes(`data-module-panel="${m}"`)), `Módulos da cidade incompletos: ${page}`);
    assert.ok(['explore', 'network', 'fleet', 'market', 'goals'].every(m => html.includes(`data-panel="${m}"`)) && !html.includes('data-panel="gas"') && html.includes('id="gas-list"') && html.includes('id="context-panel"') && html.includes('id="operation-state"'), `Barra inferior/contexto da operação incompletos: ${page}`);
  } else if (isGame) {
    assert.ok(html.includes('id="game"') && html.includes(`${base}jogos/petroleo/boot.js`), `Entrada do jogo ausente: ${page}`);
  } else {
    assert.ok(html.includes('id="search-input"'), `Busca ausente: ${page}`);
  }
  for (const [, target] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    if (!target.startsWith('/') || target.startsWith('//')) continue;
    const pathname = target.split(/[?#]/)[0];
    if (!pathname.startsWith(base)) {
      failures.push(`${page}: URL fora da base: ${target}`);
      continue;
    }
    const relative = decodeURIComponent(pathname.slice(base.length));
    if (!existsSync(join('dist', relative)) && !existsSync(join('dist', relative, 'index.html'))) {
      failures.push(`${page}: destino inexistente: ${target}`);
    }
  }
  if (page.replaceAll('\\', '/').startsWith('categories/') && !page.replaceAll('\\', '/').endsWith('categories/index.html')) {
    assert.ok(posts.some(post => html.includes(`href="${base}blog/${post.slug}"`)), `Categoria vazia: ${page}`);
  }
}

assert.deepEqual(failures, [], 'Links internos inválidos');
for (const post of posts) {
  const html = read(`blog/${post.slug}/index.html`);
  assert.equal((html.match(/<main\b/g) ?? []).length, 1, `Mais de um conteúdo principal: ${post.slug}`);
  assert.ok(html.includes('id="copy-article"') && html.includes('id="copy-fallback"'), `Compartilhamento sem alternativa manual: ${post.slug}`);
  for (const [, srcset] of html.matchAll(/srcset="([^"]+)"/g)) {
    for (const candidate of srcset.split(',')) {
      const source = candidate.trim().split(/\s+/)[0];
      if (source.startsWith(base)) assert.ok(existsSync(join('dist', source.slice(base.length))), `Imagem responsiva inexistente: ${source}`);
    }
  }
  const time = html.match(/<time datetime="([^"]+)">([^<]+)<\/time>/);
  assert.ok(time, `Data ausente: ${post.slug}`);
  const expected = new Date(time[1]).toLocaleDateString('pt-BR', {
    year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC'
  });
  assert.equal(time[2], expected, `Data deslocada: ${post.slug}`);
  assert.ok(read('rss.xml').includes(`${base}blog/${post.slug}/`), `Post ausente do RSS: ${post.slug}`);
}
assert.ok(existsSync('dist/og-default.png'), 'Imagem Open Graph ausente');
assert.ok(existsSync('dist/sitemap-index.xml'), 'Sitemap ausente');
console.log(`Site validado: ${pages.length} páginas, ${posts.length} artigos, links internos, categorias, datas, RSS e SEO.`);
