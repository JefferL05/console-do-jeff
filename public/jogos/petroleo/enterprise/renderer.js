import { RULES, clamp } from './config.js';
import { pathToRig } from './pipes.js';
import { networkDiagnostics } from './diagnostics.js';
import { biomeFor, strataWaves, undergroundDecor, surfaceFeatures, strataSpeckles } from './biomes.js';

const ellipse = (ctx, x, y, rx, ry, color) => { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill(); };
const line = (ctx, points, color, width = 2) => { ctx.beginPath(); points.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke(); };
const rect = (ctx, x, y, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
export class EnterpriseRenderer {
  constructor(canvas) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.zoom = 1; this.pan = { x: 0, y: 0 };
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)');
    // The web settings screen can force reduced motion (Phase 8). Guarded:
    // storage may be unavailable in hosted/sandboxed contexts, where only
    // the operating-system preference applies.
    try { if (globalThis.localStorage?.getItem('ouro-subsolo-reduced-motion-v1') === 'true') this.reduced = { matches: true }; } catch { /* System preference only. */ }
    this.background = document.createElement('canvas'); this.background.width = 1920; this.background.height = 1200; this.backdropKey = '';
    this.resizeObserver = new ResizeObserver(() => this.resize()); this.resizeObserver.observe(canvas); this.resize();
  }
  resize() {
    const box = this.canvas.getBoundingClientRect();
    this.width = Math.max(1, box.width); this.height = Math.max(1, box.height); this.dpr = Math.min(this.quality?.dpr || 2, devicePixelRatio || 1);
    this.canvas.width = Math.round(this.width * this.dpr); this.canvas.height = Math.round(this.height * this.dpr); this.camera();
  }
  camera() {
    this.scale = Math.min(this.width / RULES.width, this.height / RULES.height) * this.zoom;
    const overflowX = Math.max(0, (RULES.width * this.scale - this.width) / 2), overflowY = Math.max(0, (RULES.height * this.scale - this.height) / 2);
    this.pan.x = clamp(this.pan.x, -overflowX, overflowX); this.pan.y = clamp(this.pan.y, -overflowY, overflowY);
    this.x = (this.width - RULES.width * this.scale) / 2 + this.pan.x; this.y = (this.height - RULES.height * this.scale) / 2 + this.pan.y;
  }
  setZoom(zoom) { this.zoom = clamp(zoom, 1, 3); this.camera(); }
  focusPoint(x, y, zoom = 2) {
    this.setZoom(zoom);
    this.pan.x = (RULES.width / 2 - x) * this.scale;
    this.pan.y = (RULES.height / 2 - y) * this.scale;
    this.camera();
  }
  world(clientX, clientY) { const r = this.canvas.getBoundingClientRect(); return { x: (clientX - r.left - this.x) / this.scale, y: (clientY - r.top - this.y) / this.scale }; }
  // Fundo em cache do corte geológico: céu e horizonte estáveis por
  // região; subsolo procedural por semente do terreno (biomes.js).
  // Redesenha só quando região ou semente mudam — custo zero por frame.
  backdrop(region, seed) {
    const key = `${region}:${seed >>> 0}`;
    if (key === this.backdropKey) return;
    this.backdropKey = key;
    const biome = biomeFor(region);
    const ctx = this.background.getContext('2d'); ctx.setTransform(2, 0, 0, 2, 0, 0);
    const W = RULES.width, H = RULES.height, S = RULES.surface;
    // 1) Céu e sol.
    rect(ctx, 0, 0, W, H, biome.strata.at(-1));
    const sky = ctx.createLinearGradient(0, 0, 0, S);
    sky.addColorStop(0, biome.sky[0]); sky.addColorStop(1, biome.sky[1]);
    rect(ctx, 0, 0, W, S, sky);
    ellipse(ctx, biome.sunX, biome.sunY, 44, 44, '#ffffff14');
    ellipse(ctx, biome.sunX, biome.sunY, 24, 24, biome.sun);
    // 2) Horizonte em três planos (identidade fixa da região).
    for (let layer = 0; layer < 3; layer++) {
      ctx.beginPath(); ctx.moveTo(0, S);
      for (let x = 0; x <= W; x += 16)
        ctx.lineTo(x, 74 + layer * 14 + Math.sin(x / (110 - layer * 18) + layer * 1.7 + region) * (13 - layer * 3));
      ctx.lineTo(W, S); ctx.closePath(); ctx.fillStyle = biome.horizon[layer]; ctx.fill();
    }
    const features = surfaceFeatures(region);
    // Formações do horizonte: mesas, picos nevados e a linha de cedros.
    for (const f of features) {
      if (f.kind === 'mesa') {
        const w = 150 * f.size, top = S - 52 * f.size;
        ctx.beginPath();
        ctx.moveTo(f.x - w / 2, S); ctx.lineTo(f.x - w * 0.34, top); ctx.lineTo(f.x + w * 0.34, top); ctx.lineTo(f.x + w / 2, S);
        ctx.closePath(); ctx.fillStyle = biome.horizon[1]; ctx.fill();
        rect(ctx, f.x - w * 0.36, top - 3, w * 0.72, 5, biome.horizon[0]);
        line(ctx, [{ x: f.x - w * 0.3, y: top + 16 }, { x: f.x + w * 0.3, y: top + 16 }], '#00000018', 3);
        line(ctx, [{ x: f.x - w * 0.38, y: top + 30 }, { x: f.x + w * 0.38, y: top + 30 }], '#00000014', 3);
      } else if (f.kind === 'peak') {
        const w = 170 * f.size, top = S - 78 * f.size;
        ctx.beginPath();
        ctx.moveTo(f.x - w / 2, S); ctx.lineTo(f.x, top); ctx.lineTo(f.x + w / 2, S);
        ctx.closePath(); ctx.fillStyle = biome.horizon[1]; ctx.fill();
        ctx.beginPath();
        ctx.moveTo(f.x - w * 0.16, top + 22 * f.size); ctx.lineTo(f.x, top); ctx.lineTo(f.x + w * 0.16, top + 22 * f.size);
        ctx.lineTo(f.x + w * 0.05, top + 17 * f.size); ctx.lineTo(f.x - w * 0.04, top + 20 * f.size);
        ctx.closePath(); ctx.fillStyle = '#f2f7f0'; ctx.fill();
      }
    }
    // 3) Estratos geológicos com fronteiras onduladas pela semente.
    const waves = strataWaves(seed, biome.strata.length);
    const band = (H - S) / biome.strata.length;
    biome.strata.forEach((color, layer) => {
      const wave = waves[layer], baseY = S + layer * band;
      ctx.beginPath(); ctx.moveTo(0, baseY + Math.sin(wave.phase) * wave.amplitude);
      for (let x = 0; x <= W; x += 16)
        ctx.lineTo(x, baseY + Math.sin(x * wave.frequency * Math.PI * 2 + wave.phase) * wave.amplitude);
      ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fillStyle = color; ctx.fill();
      if (layer) { // linha de contato entre camadas
        ctx.beginPath();
        for (let x = 0; x <= W; x += 16) {
          const y = baseY + Math.sin(x * wave.frequency * Math.PI * 2 + wave.phase) * wave.amplitude;
          x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.strokeStyle = '#00000022'; ctx.lineWidth = 2; ctx.stroke();
      }
    });
    // Textura de grãos dos estratos (sem emenda: são pontos, não ladrilho).
    for (const grain of strataSpeckles(seed, region)) {
      ctx.globalAlpha = grain.alpha; rect(ctx, grain.x, grain.y, grain.w, 1.2, biome.speckle);
    }
    ctx.globalAlpha = 1;
    // 4) Decoração subterrânea procedural, atrás de tudo que é jogável.
    for (const item of undergroundDecor(seed, region)) {
      if (item.kind === 'cavity') {
        ellipse(ctx, item.x, item.y, item.rx, item.ry, '#00000030');
        ellipse(ctx, item.x, item.y - item.ry * 0.25, item.rx * 0.82, item.ry * 0.62, '#00000026');
      } else if (item.kind === 'stone') {
        ctx.save(); ctx.translate(item.x, item.y); ctx.rotate(item.angle);
        ctx.beginPath();
        ctx.moveTo(-item.rx, item.ry * 0.4); ctx.lineTo(-item.rx * 0.3, -item.ry); ctx.lineTo(item.rx * 0.7, -item.ry * 0.6); ctx.lineTo(item.rx, item.ry * 0.5); ctx.closePath();
        ctx.fillStyle = item.tone > 0.5 ? biome.rock : biome.rockLight; ctx.globalAlpha = 0.5; ctx.fill(); ctx.restore(); ctx.globalAlpha = 1;
      } else if (item.kind === 'root') {
        ctx.strokeStyle = '#3d2c1e99'; ctx.lineCap = 'round';
        for (const branch of [-1, -0.4, 0.3, 1]) {
          ctx.beginPath(); ctx.moveTo(item.x, item.y);
          ctx.quadraticCurveTo(
            item.x + branch * item.rx * 0.5 + item.angle * 30, item.y + item.ry * 0.55,
            item.x + branch * item.rx, item.y + item.ry * (0.75 + Math.abs(branch) * 0.25));
          ctx.lineWidth = 2.4 - Math.abs(branch); ctx.stroke();
        }
      } else if (item.kind === 'cave') {
        // Entrada de caverna decorativa (referência da folha): arco de
        // pedra com boca escura — sem função mecânica, atrás das reservas.
        ctx.beginPath();
        ctx.moveTo(item.x - item.rx, item.y + item.ry);
        ctx.quadraticCurveTo(item.x - item.rx, item.y - item.ry, item.x, item.y - item.ry * 1.15);
        ctx.quadraticCurveTo(item.x + item.rx, item.y - item.ry, item.x + item.rx, item.y + item.ry);
        ctx.closePath(); ctx.fillStyle = biome.rock; ctx.globalAlpha = 0.85; ctx.fill(); ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.moveTo(item.x - item.rx * 0.42, item.y + item.ry);
        ctx.quadraticCurveTo(item.x - item.rx * 0.42, item.y - item.ry * 0.35, item.x, item.y - item.ry * 0.45);
        ctx.quadraticCurveTo(item.x + item.rx * 0.42, item.y - item.ry * 0.35, item.x + item.rx * 0.42, item.y + item.ry);
        ctx.closePath(); ctx.fillStyle = '#17110c'; ctx.fill();
        ellipse(ctx, item.x - item.rx * 0.72, item.y - item.ry * 0.55, 4.5, 3.4, biome.rockLight);
        ellipse(ctx, item.x + item.rx * 0.66, item.y - item.ry * 0.7, 5, 3.8, biome.rockLight);
      } else if (item.kind === 'ice-vein') {
        ctx.save(); ctx.translate(item.x, item.y); ctx.rotate(item.angle);
        ellipse(ctx, 0, 0, item.rx, item.ry * 0.5, '#cfe6e84d');
        line(ctx, [{ x: -item.rx, y: 0 }, { x: item.rx, y: 0 }], '#eaf6f266', 1.6);
        ctx.restore();
      }
    }
    // Profundidade: o fundo do corte escurece com a profundidade.
    const depth = ctx.createLinearGradient(0, S, 0, H);
    depth.addColorStop(0, '#00000000'); depth.addColorStop(1, '#00000038');
    rect(ctx, 0, S, W, H - S, depth);
    // 5) Superfície e elementos do bioma, estáveis por região.
    rect(ctx, 0, S - 7, W, 7, biome.surface);
    rect(ctx, 0, S - 2, W, 2.5, biome.groundLine);
    for (const f of features) {
      if (f.kind === 'cedar') {
        const h = 52 * f.size;
        rect(ctx, f.x - 2, S - h * 0.34, 4, h * 0.34, '#4a3826');
        for (let tier = 0; tier < 3; tier++) {
          const w = (30 - tier * 7) * f.size, y = S - h * (0.3 + tier * 0.24);
          ctx.beginPath(); ctx.moveTo(f.x, y - h * 0.3); ctx.lineTo(f.x - w / 2, y); ctx.lineTo(f.x + w / 2, y); ctx.closePath();
          ctx.fillStyle = tier % 2 ? '#3d5f47' : '#476b50'; ctx.fill();
        }
      } else if (f.kind === 'round-tree') {
        const h = 46 * f.size;
        rect(ctx, f.x - 2.5, S - h * 0.42, 5, h * 0.42, '#5a4230');
        ellipse(ctx, f.x, S - h * 0.72, 21 * f.size, 17 * f.size, '#4c7a45');
        ellipse(ctx, f.x - 13 * f.size, S - h * 0.58, 13 * f.size, 11 * f.size, '#59854e');
        ellipse(ctx, f.x + 13 * f.size, S - h * 0.6, 14 * f.size, 12 * f.size, '#426e3e');
        ellipse(ctx, f.x - 6 * f.size, S - h * 0.82, 9 * f.size, 6 * f.size, '#6b9a5c');
      } else if (f.kind === 'cactus') {
        const h = 44 * f.size;
        ctx.strokeStyle = '#3e7a44'; ctx.lineCap = 'round';
        ctx.lineWidth = 7 * f.size;
        line(ctx, [{ x: f.x, y: S - 1 }, { x: f.x, y: S - h }], '#3e7a44', 7 * f.size);
        ctx.lineWidth = 5 * f.size;
        ctx.beginPath(); ctx.moveTo(f.x, S - h * 0.55); ctx.lineTo(f.x - 10 * f.size, S - h * 0.55); ctx.lineTo(f.x - 10 * f.size, S - h * 0.78); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(f.x, S - h * 0.68); ctx.lineTo(f.x + 10 * f.size, S - h * 0.68); ctx.lineTo(f.x + 10 * f.size, S - h * 0.88); ctx.stroke();
        line(ctx, [{ x: f.x - 1.5 * f.size, y: S - 3 }, { x: f.x - 1.5 * f.size, y: S - h + 3 }], '#5da05f', 1.6);
      } else if (f.kind === 'spire') {
        const h = 58 * f.size, w = 34 * f.size;
        ctx.beginPath();
        ctx.moveTo(f.x - w / 2, S); ctx.lineTo(f.x - w * 0.18, S - h * 0.72); ctx.lineTo(f.x, S - h);
        ctx.lineTo(f.x + w * 0.22, S - h * 0.66); ctx.lineTo(f.x + w / 2, S);
        ctx.closePath(); ctx.fillStyle = biome.horizon[1]; ctx.fill();
        line(ctx, [{ x: f.x, y: S - h }, { x: f.x + w * 0.1, y: S - h * 0.3 }], '#00000022', 3);
        line(ctx, [{ x: f.x - w * 0.3, y: S - h * 0.42 }, { x: f.x + w * 0.34, y: S - h * 0.42 }], '#00000018', 3);
      } else if (f.kind === 'snow-pine') {
        const h = 48 * f.size;
        rect(ctx, f.x - 2, S - h * 0.3, 4, h * 0.3, '#4a3826');
        for (let tier = 0; tier < 3; tier++) {
          const w = (28 - tier * 6.5) * f.size, y = S - h * (0.26 + tier * 0.24);
          ctx.beginPath(); ctx.moveTo(f.x, y - h * 0.3); ctx.lineTo(f.x - w / 2, y); ctx.lineTo(f.x + w / 2, y); ctx.closePath();
          ctx.fillStyle = tier % 2 ? '#33523f' : '#3d5f47'; ctx.fill();
          line(ctx, [{ x: f.x - w * 0.32, y: y - 1.5 }, { x: f.x + w * 0.32, y: y - 1.5 }], '#eef5ee', 2.4);
        }
      } else if (f.kind === 'shrub') {
        const w = 16 * f.size;
        ellipse(ctx, f.x, S - 4, w / 2, 5 * f.size, biome.horizon[2]);
        ellipse(ctx, f.x - w * 0.28, S - 6, w * 0.3, 4 * f.size, biome.horizon[1]);
        ellipse(ctx, f.x + w * 0.28, S - 6, w * 0.3, 4 * f.size, biome.horizon[1]);
      } else if (f.kind === 'surface-rock') {
        const w = 13 * f.size;
        ctx.beginPath();
        ctx.moveTo(f.x - w / 2, S - 1); ctx.lineTo(f.x - w * 0.2, S - 8 * f.size); ctx.lineTo(f.x + w * 0.3, S - 6 * f.size); ctx.lineTo(f.x + w / 2, S - 1);
        ctx.closePath(); ctx.fillStyle = biome.rock; ctx.fill();
        if (biome.feature === 'snowpeaks') rect(ctx, f.x - w * 0.24, S - 8 * f.size, w * 0.5, 2.4, '#f2f7f0');
      }
    }
    if (biome.feature === 'snowpeaks') {
      rect(ctx, 0, S - 3, W, 3, '#f4f8f2');
      // Pingentes de gelo na borda do corte, como na referência nevada.
      ctx.fillStyle = '#e8f2f2cc';
      for (let x = 8; x < W; x += 26) {
        const len = 5 + ((x * 37) % 9);
        ctx.beginPath(); ctx.moveTo(x, S); ctx.lineTo(x + 3.4, S); ctx.lineTo(x + 1.7, S + len); ctx.closePath(); ctx.fill();
      }
    }
  }
  draw(operation, view) {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); rect(ctx, 0, 0, this.width, this.height, '#102923');
    if (!operation) return;
    this.backdrop(operation.region, operation.seed);
    const biome = biomeFor(operation.region);
    ctx.setTransform(this.scale * this.dpr, 0, 0, this.scale * this.dpr, this.x * this.dpr, this.y * this.dpr);
    ctx.drawImage(this.background, 0, 0, 960, 600);
    const label = (text, x, y, color = '#ffedbf', size = 12) => {
      ctx.font = `700 ${size}px system-ui`; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = '#163a30'; ctx.strokeText(text, x, y); ctx.fillStyle = color; ctx.fillText(text, x, y);
    };
    for (const s of operation.surveys) ellipse(ctx, s.x, s.y, s.radius, s.radius, '#ffe5a70a');
    for (const rock of operation.obstacles) {
      const ice = rock.kind === 'ice';
      ellipse(ctx, rock.x, rock.y + 3, rock.rx, rock.ry, '#0000002e');
      ellipse(ctx, rock.x, rock.y, rock.rx, rock.ry, ice ? '#9fc9cd' : biome.rock);
      ellipse(ctx, rock.x - rock.rx * .25, rock.y - rock.ry * .35, rock.rx * .62, rock.ry * .55, ice ? '#c4e2e2' : biome.rockLight);
      line(ctx, [{ x: rock.x - rock.rx * .8, y: rock.y }, { x: rock.x - 10, y: rock.y - 7 }, { x: rock.x + rock.rx * .8, y: rock.y + 4 }], ice ? '#eefaf0' : '#00000033', 3);
      line(ctx, [{ x: rock.x - rock.rx * .45, y: rock.y - rock.ry * .5 }, { x: rock.x - rock.rx * .2, y: rock.y + rock.ry * .45 }], ice ? '#ffffff88' : '#00000026', 2);
      line(ctx, [{ x: rock.x + rock.rx * .3, y: rock.y - rock.ry * .55 }, { x: rock.x + rock.rx * .55, y: rock.y + rock.ry * .4 }], ice ? '#ffffff66' : '#00000026', 2);
    }
    for (const p of operation.pockets) if (p.revealed || operation.ended) {
      ellipse(ctx, p.x, p.y + 2, p.rx + 5, p.ry + 5, '#8a642f');
      ellipse(ctx, p.x, p.y, p.rx + 3.5, p.ry + 3.5, '#c99a4e');
      ellipse(ctx, p.x - p.rx * .55, p.y - p.ry * .75, 4.5, 3.4, '#a87f42');
      ellipse(ctx, p.x + p.rx * .6, p.y - p.ry * .65, 5.2, 3.8, '#b98d49');
      ellipse(ctx, p.x + p.rx * .25, p.y + p.ry * .85, 4, 3, '#a87f42');
      ellipse(ctx, p.x, p.y, p.rx, p.ry, '#2c2015');
      if (p.kind === 'relic') { label(p.collected ? '◆' : '◇', p.x, p.y + 6, '#ffe898', 22); continue; }
      if (p.amount > 0) {
        const fillRy = Math.max(2, p.ry * p.amount / p.initial);
        ellipse(ctx, p.x, p.y, p.rx * .95, fillRy, p.kind === 'gas' ? '#abd4aa' : '#0d0f10');
        ellipse(ctx, p.x - p.rx * .3, p.y - fillRy * .45, p.rx * .42, Math.max(1.2, fillRy * .3), p.kind === 'gas' ? '#dff2d2aa' : '#5a6a72aa');
      }
      label(p.kind === 'gas' ? `G${p.id + 1}` : `R${p.id + 1}`, p.x, p.y - p.ry - 7, '#f7e6bd', 11);
    }
    const flowing = new Set();
    if (!this.reduced.matches && this.quality?.effects !== false && !operation.ended) for (const node of operation.nodes) {
      if (node.pocketId === null || operation.pockets[node.pocketId].amount <= 0 || operation.rigs[node.rigId].storage >= operation.rigs[node.rigId].capacity) continue;
      const path = pathToRig(operation, node.id);
      if (path?.every(e => e.open && e.progress >= 1)) for (const edge of path) flowing.add(edge.id);
    }
    const bottlenecks = new Set(networkDiagnostics(operation).limited);
    for (const edge of operation.edges) {
      const from = operation.nodes[edge.from], to = operation.nodes[edge.to], end = { x: from.x + (to.x - from.x) * edge.progress, y: from.y + (to.y - from.y) * edge.progress };
      line(ctx, [from, end], bottlenecks.has(edge.id) ? '#d87e45' : '#293a31', 6 + edge.level * 3); line(ctx, [from, end], edge.open ? '#d9c79e' : '#8d8070', 2 + edge.level * 2);
      if (bottlenecks.has(edge.id)) label('!', (from.x + end.x) / 2 + 10, (from.y + end.y) / 2, '#ffd09e', 16);
      if (flowing.has(edge.id)) {
        const phase = (operation.elapsed * .55 + edge.id * .17) % 1;
        ellipse(ctx, end.x + (from.x - end.x) * phase, end.y + (from.y - end.y) * phase, 2.5, 2.5, '#ffe6a4');
      }
      if (edge.progress < 1) { ellipse(ctx, end.x, end.y, 5, 5, '#f3c66f'); label(`${Math.floor(edge.progress * 100)}%`, end.x, end.y - 10); }
      if (!edge.open) label('×', (from.x + to.x) / 2, (from.y + to.y) / 2 + 3, '#ffb58a', 18);
    }
    for (const lineGas of operation.gasLines) {
      const p = operation.pockets[lineGas.pocketId], end = { x: lineGas.side === 'west' ? 20 : 940, y: RULES.surface };
      ctx.setLineDash([8, 6]); line(ctx, [p, { x: p.x + (end.x - p.x) * lineGas.progress, y: p.y + (end.y - p.y) * lineGas.progress }], lineGas.open ? '#c7f0a8' : '#799b80', 3); ctx.setLineDash([]);
    }
    for (const node of operation.nodes) {
      ellipse(ctx, node.x, node.y, node.id === view.source ? 8 : 4, node.id === view.source ? 8 : 4, node.id === view.source ? '#fff0b4' : '#354c3e');
    }
    for (const marker of operation.markers) if (!operation.pockets[marker.pocketId].revealed) {
      line(ctx, [{ x: marker.x, y: 120 }, { x: marker.x, y: 96 }], '#3e503c', 2); rect(ctx, marker.x, 96, 18, 10, '#efc870'); label('?', marker.x + 9, 105, '#203d31', 10);
    }
    for (const rig of operation.rigs) {
      const x = rig.x, active = operation.nodes.some(n => n.rigId === rig.id && n.pocketId !== null && operation.pockets[n.pocketId].amount > 0);
      const motion = this.reduced.matches || this.quality?.effects === false || !active ? 0 : Math.sin(operation.elapsed * 4 + x) * 4;
      line(ctx, [{ x: x - 15, y: 118 }, { x: x - 5, y: 54 }, { x: x + 5, y: 54 }, { x: x + 15, y: 118 }], '#294438', 4);
      for (let y = 65; y < 110; y += 13) line(ctx, [{ x: x - 10, y: y + 12 }, { x: x + 9, y }, { x: x - 9, y }], '#c6af77', 2);
      line(ctx, [{ x, y: 55 }, { x, y: 103 + motion }], '#e7d3a0', 2); rect(ctx, x - 8, 51, 16, 5, '#e1b565');
      rect(ctx, x + 17, 95, 10, 22, '#254536'); rect(ctx, x + 18, 116 - 20 * rig.storage / rig.capacity, 8, 20 * rig.storage / rig.capacity, rig.fullTime > 0 ? '#ef956b' : '#e9c579');
      label(`T${rig.id + 1}`, x, 44, '#ffedbf', 12);
    }
    for (const tank of operation.tanks) {
      rect(ctx, tank.x - 19, 84, 38, 32, '#829885'); ellipse(ctx, tank.x, 84, 19, 5, '#c8cdb0');
      rect(ctx, tank.x - 3, 90, 6, 23, '#284536'); rect(ctx, tank.x - 2, 112 - 20 * tank.storage / tank.capacity, 4, 20 * tank.storage / tank.capacity, '#f2c979'); label(`A${tank.id + 1}`, tank.x, 72);
    }
    for (const side of ['west', 'east']) {
      const x = side === 'west' ? 20 : 940;
      rect(ctx, x - 19, 85, 38, 32, side === 'west' ? '#a9674d' : '#4f7665'); rect(ctx, x - 22, 79, 44, 6, '#2d4d3d');
      rect(ctx, x - 12, 91, 7, 9, '#edd7a1'); rect(ctx, x + 5, 91, 7, 9, '#edd7a1'); label(operation.prices[side].toFixed(2), x + (side === 'west' ? 15 : -15), 65);
    }
    for (const truck of operation.trucks) {
      const x = truck.x, y = 115 - (truck.id % 2) * 2;
      ellipse(ctx, x, y + 3, 14, 2, '#263c3540'); rect(ctx, x - 13, y - 11, 18, 9, truck.cargo ? '#e3b563' : '#a5b39b'); ellipse(ctx, x - 4, y - 11, 9, 3, truck.cargo ? '#f3d28c' : '#c7cead');
      rect(ctx, x + 5, y - 14, 9, 12, '#284d3b'); rect(ctx, x + 7, y - 12, 5, 5, '#d1e1bd');
      for (const wx of [-8, 10]) { ellipse(ctx, x + wx, y, 3, 3, '#213b30'); ellipse(ctx, x + wx, y, 1, 1, '#b7bb95'); }
    }
    for (const e of operation.explorers) {
      if (e.tool === 'prospector') { ellipse(ctx, e.x, 98, 4, 5, '#e3bd81'); rect(ctx, e.x - 4, 103, 8, 13, '#365441'); label('⌕', e.x, 88); }
      else { ellipse(ctx, e.x + Math.sin(e.age) * 14, e.y, 7, 5, '#edd38b'); }
    }
    if (view.preview) {
      const p = view.preview;
      ctx.setLineDash([6 / this.scale, 4 / this.scale]);
      if (p.tool === 'scan') { ctx.beginPath(); ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2); ctx.strokeStyle = '#fff0be'; ctx.lineWidth = 2 / this.scale; ctx.stroke(); }
      else if (p.tool === 'pipe' && operation.nodes[p.source]) {
        const points = [operation.nodes[p.source], ...(p.route ? view.route : [p])];
        line(ctx, points, p.ok ? '#fff0be' : '#ffa88a', 2 / this.scale);
        for (const [i, point] of points.entries()) if (i) { ellipse(ctx, point.x, point.y, 4 / this.scale, 4 / this.scale, '#ffe2a0'); label(String(i), point.x + 9 / this.scale, point.y - 8 / this.scale); }
      }
      else { ctx.beginPath(); ctx.arc(p.x, p.y, 14, 0, Math.PI * 2); ctx.strokeStyle = '#fff0be'; ctx.stroke(); }
      ctx.setLineDash([]);
    }
    if (view.touchCursor || view.cursor) { const p = view.touchCursor || view.cursor; line(ctx, [{ x: p.x - 8, y: p.y }, { x: p.x + 8, y: p.y }], '#fff5c8', 2 / this.scale); line(ctx, [{ x: p.x, y: p.y - 8 }, { x: p.x, y: p.y + 8 }], '#fff5c8', 2 / this.scale); if (view.touchCursor) { ctx.beginPath(); ctx.arc(p.x, p.y, 12 / this.scale, 0, Math.PI * 2); ctx.strokeStyle = '#ffe2a5'; ctx.lineWidth = 1 / this.scale; ctx.stroke(); } }
  }
}
