// Vídeo do fundo do menu do Ouro do Subsolo (loop pixelcore de 6 s).
// Endpoint estático no mesmo padrão do robots.txt.ts: a build decodifica
// o base64 de src/data/ouro-loop-assets.ts e publica o MP4 real em
// /jogos/ouro-loop.mp4. Ver o porquê no cabeçalho daquele arquivo.
import { LOOP_MP4_BASE64 } from '../../data/ouro-loop-assets';

export function GET() {
  const bytes = new Uint8Array(Buffer.from(LOOP_MP4_BASE64, 'base64'));
  return new Response(bytes, {
    headers: {
      'Content-Type': 'video/mp4',
    },
  });
}
