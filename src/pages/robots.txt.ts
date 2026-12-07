// robots.txt dinâmico: gerado a partir do site configurado no astro.config,
// para funcionar tanto na Vercel quanto no GitHub Pages sem duplicar arquivo.
export function GET(context: { site?: URL }) {
  const base = import.meta.env.BASE_URL;
  const sitemap = context.site
    ? new URL(`${base}sitemap-index.xml`, context.site).toString()
    : `${base}sitemap-index.xml`;

  const body = ['User-agent: *', 'Allow: /', '', `Sitemap: ${sitemap}`, ''].join('\n');

  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8'
    }
  });
}
