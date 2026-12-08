// Pôster do fundo do menu do Ouro do Subsolo (primeiro frame do loop
// pixelcore, 960x540). Endpoint estático no mesmo padrão do
// robots.txt.ts: a build decodifica o base64 de
// src/data/ouro-loop-assets.ts e publica o PNG real em
// /jogos/ouro-loop-poster.png. Ver o porquê no cabeçalho daquele arquivo.
import { LOOP_POSTER_BASE64 } from '../../data/ouro-loop-assets';

export function GET() {
  const bytes = new Uint8Array(Buffer.from(LOOP_POSTER_BASE64, 'base64'));
  return new Response(bytes, {
    headers: {
      'Content-Type': 'image/png',
    },
  });
}
