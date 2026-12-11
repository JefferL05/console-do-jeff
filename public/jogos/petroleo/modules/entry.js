// Decisão de entrada do modo rápido, pura e testável.
//
// O botão JOGAR/CONTINUAR do hub (e os cartões "Jogar neste terreno" dos
// mapas) apontam para /jogos/petroleo/?jogar=1: quem toca em jogar entra
// direto no campo, sem a tela inicial de opções. A visita direta, sem o
// parâmetro, mantém a tela inicial — quem chega pelo link ainda escolhe.
//
// Regra de proteção do save: com expedição em andamento, a entrada direta
// CONTINUA essa expedição; nunca inicia outra por cima. A única exceção é
// pedir explicitamente outra concessão (?perfil= diferente da salva, vindo
// dos mapas): aí a tela inicial abre com ela pré-selecionada, e substituir
// a partida salva continua sendo uma escolha do jogador em "Explorar este
// terreno" — nunca um efeito colateral de tocar em jogar.
export function parseEntryParams(search) {
  try {
    const params = new URLSearchParams(search || '');
    const play = params.get('jogar');
    const raw = params.get('perfil');
    const requested = raw === null || raw.trim() === '' ? NaN : Number(raw);
    return {
      play: play === '1' || play === '',
      profile: Number.isInteger(requested) && requested >= 0 ? requested : null,
    };
  } catch {
    return { play: false, profile: null };
  }
}

// game: partida salva (ou null). Retorna a ação de abertura:
// 'home' (tela inicial), 'continue' (retomar a salva) ou 'start' (nova
// expedição padrão). profile é a concessão pedida na URL, ainda sem validar
// contra o progresso desbloqueado — quem valida é o app.
export function decideEntry({ search, game } = {}) {
  const { play, profile } = parseEntryParams(search);
  if (!play) return { action: 'home', profile };
  if (game && !game.ended) {
    if (profile !== null && profile !== game.profile) return { action: 'home', profile };
    return { action: 'continue', profile: game.profile };
  }
  return { action: 'start', profile };
}
