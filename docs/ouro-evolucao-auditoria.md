# Ouro do Subsolo — Evolução profissional: auditoria e plano (Fases 1–3)

**Data:** 2026-12-07 · **Branch:** `jogo/evolucao-fase-1-auditoria` · **Base:** main `6ecca5d` (PR #6, balanceamento rules 3)
**Escopo deste documento:** somente auditoria, documentação da arquitetura atual e planejamento, conforme a ordem obrigatória do prompt master (Fases 1–3). **Nenhum código do jogo foi alterado.** Alterações estruturais só começam após aprovação deste relatório.

---

## 1. Resumo executivo

O Ouro do Subsolo **não é um protótipo**: é um jogo de estratégia/gestão completo e publicado, com dois modos jogáveis, campanha de 10 temporadas, saves validados, testes automatizados (57 suítes somando os conjuntos) e pacotes para web, YouTube Playables e Android. Boa parte do que o prompt master pede nas Fases 4–8 **já existe em outra forma** (menu inicial, campanha, progressão por desbloqueio, configurações de áudio/qualidade, estatísticas de campanha) — o trabalho ali é de **organização em telas e de completar lacunas**, não de criação do zero.

O que **não existe de verdade** e representa o trabalho grande é:

1. **Multiplayer online real** — hoje os "rivais" são simulados localmente de forma determinística. Não há servidor, contas, salas nem rede. É a Fase 9–10 e concentra quase todo o custo, o risco e as decisões de dinheiro.
2. **Perfil do jogador unificado com XP/níveis e conquistas** — existem medalhas, fichas, tecnologias e históricos separados por modo, mas não há uma identidade única de jogador que some tudo.
3. **Hub de navegação em telas** — hoje há duas páginas independentes (partida rápida e campanha) com diálogos internos; não há um menu principal único que ligue tudo (mapas, perfil, conquistas, configurações, créditos).

**Recomendação central:** executar as Fases 4–8 reaproveitando os sistemas atuais (esforço pequeno/médio), e tratar o multiplayer como **projeto separado com decisão prévia de hospedagem/custo**, começando pelo formato que a arquitetura atual realmente sustenta bem — **competição assíncrona/por resultados validados no servidor** — antes de qualquer tempo real sincronizado.

---

## 2. Fase 1 — Estado atual do projeto

### 2.1 Engine e renderização

| Item | Situação verificada |
|---|---|
| Linguagem | JavaScript puro (ES modules), sem framework de jogo, sem dependências de runtime no jogo |
| Render | **Canvas 2D** desenhado por código (`modules/renderer.js`, `enterprise/renderer.js`) — sem imagens externas, sem WebGL |
| Loop | Simulação em passo fixo de **1/30 s**, renderização via `requestAnimationFrame`, HUD limitado a ~150 ms, DPR máx. 2, fundo em cache |
| Site | Astro + Tailwind; o jogo vive em `public/jogos/petroleo/` e é servido como arquivos estáticos |
| Hospedagem | **GitHub Pages (estático)** — não executa Node, WebSocket nem banco de dados |
| Entradas | Toque, mouse, teclado e **controle Xbox** (Gamepad API) |
| Áudio | Web Audio: trilha country/folk sintetizada (`modules/music.js`) e efeitos; preferências salvas; no Android, camada própria (`mobile/audio.js`) |
| Idiomas | pt-BR como língua-fonte; **en** traduzido na camada de apresentação (`modules/i18n.js`, só partida rápida/Playables). Campanha apenas em pt-BR |

### 2.2 Como o gameplay funciona

**Partida rápida** (`game.js` + `modules/`): partida cronometrada (3 ou 5 min) em um terreno gerado por semente. Explorar (sondagem paga) → perfurar poços e ramificações → tanque e frota transportam → vender nos mercados Oeste/Leste ou Guardar, pelo preço vigente **na entrega**. Três concessões com metas de lucro e 3 medalhas cada; concluir libera a próxima e rende fichas para a **oficina permanente** (3 pesquisas × 3 níveis).

**Campanha empresarial** (`enterprise/`): 10 temporadas em 5 regiões. Na cidade: prefeitura (leilões de lotes + lote municipal), oficina com 8 tecnologias permanentes, bolsa (leilão de 5% de participações por temporada contra **3 rivais determinísticos**), banco (empréstimo/juros) e histórico. Na operação (5 min): exploração (scanner/prospector/sonda), rede de torres e tubos por segmentos com vazão compartilhada, logística com frota de até 12 veículos e tanques, 2 mercados com contratos, gás, modos de risco (Tranquilo/Empresarial com derramamento e multa) e balanço ao final. Vence a campanha quem termina com mais participações; patrimônio líquido desempata.

**Determinismo (ponto-chave para o multiplayer):** terrenos, preços, rivais e resultados derivam de **sementes** (`seededRandom` em `modules/terrain.js`) e a simulação roda em passos fixos. Os módulos de regra (`modules/simulation.js`, `enterprise/*.js` de regra) **não dependem do DOM** e já são exercitados de forma pura pelas suítes de teste e de balanceamento — inclusive reexecutando partidas inteiras a partir da semente.

### 2.3 Sistemas existentes (inventário)

- Terreno procedural por semente com validação de reprodutibilidade (3.000 terrenos na suíte).
- Economia completa com conservação auditável de dinheiro e petróleo (as suítes verificam que nada é criado/destruído fora das regras).
- Progressão por desbloqueio: concessões 1→3 (rápida) e regiões 1→5 (campanha, via temporadas).
- Medalhas/objetivos dinâmicos nos dois modos; contratos e metas por região com versionamento de regras (`rules: 1/2/3` — saves antigos mantêm as regras deles).
- Rivais simulados com 3 estilos (conservadora, expansionista, especuladora), retratos vetoriais e comentários.
- Guia/tutorial interativo nos dois modos.
- Diagnóstico de gargalos (vazão de tubos, ETA de entregas, avisos de tanque).
- Pausa real (congela a simulação), pausa ao sair da aba, `prefers-reduced-motion`.

### 2.4 "Mapas" deste jogo

Não há mapas desenhados à mão: os "mapas" são **perfis de terreno parametrizados** — 3 concessões (rápida) e 5 regiões (campanha), cada uma com quantidade de reservas, obstáculos (rocha, gelo), recursos (gás), paleta/cenário próprios e meta. A variação dentro de cada perfil vem da semente. Para a tela de Seleção de Mapas (Fase 6), são esses 8 perfis — mais a semente de cada partida — que viram "mapas" selecionáveis, com prévia gerável pelo próprio renderer de terreno.

### 2.5 Salvamento

| Modo | Formato | Onde | Proteções |
|---|---|---|---|
| Rápida | Envelope **v2** (`ouro-subsolo-save-v2`) | localStorage no site; `loadData/saveData` no YouTube | Validação total do estado (terreno regenerado e conferido, conservação de recursos); save inválido é rejeitado sem apagar progresso válido |
| Campanha | Envelope **v3** (`ouro-subsolo-enterprise-v3`) | localStorage, **3 slots** + slot ativo | Backup válido por slot, export/import JSON validado, tela de recuperação, migração de pesquisas do v2 |
| Android | Mesmos formatos, via camada nativa Capacitor | Armazenamento do app | Funciona offline |

**Não há nenhuma conta de usuário, login ou sincronização em nuvem própria.** O único vínculo externo é o recorde (`sendScore`) no YouTube Playables.

### 2.6 Telas e menus atuais

- **Partida rápida:** uma página (`src/pages/jogos/petroleo.astro`) com diálogo inicial (duração, concessões, oficina, recorde), diálogo de pausa (continuar, música, efeitos, controle Xbox, ajuda, recomeçar, voltar), ajuda, metas, melhorias e resultado. É um menu funcional, mas **mistura menu, seleção de mapa e progressão no mesmo diálogo**.
- **Campanha:** página própria (`src/pages/jogos/petroleo/campanha.astro`) com cidade (4 cartões), operação com 6 painéis, manuais, balanço, saves e recuperação. Não se comunica visualmente com a rápida além de um link.
- **Não existem:** menu principal unificado, tela de perfil, tela de conquistas, tela de créditos, tela de configurações dedicada (as opções vivem espalhadas: pausa da rápida, painel "Som e controles" do mobile/Android, dificuldade e guia na cidade da campanha).

### 2.7 Configurações atuais (dispersas)

Música liga/desliga e efeitos liga/desliga (rápida, salvos no v2); no mobile/Android: volumes de música/efeitos 0–100, mudo, vibração, mira deslocada e **qualidade gráfica** (auto/econômica 30 fps/alta 60 fps) salvos localmente; controle Xbox liga/desliga; tutorial liga/desliga; dificuldade e guia (campanha). **Não existem:** volume geral único na web, resolução, tela cheia, velocidade de animação, idioma selecionável na web (só via host do YouTube), página de acessibilidade (há suporte parcial: alvos de 48 px, teclado, leitores de tela descritos no canvas, movimento reduzido).

### 2.8 Testes e validação atuais

`check:game` (20 suítes), `check:campaign` (18), `check:improvements` (8), `check:playables` (11), `check:campaign:balance` (400 temporadas simuladas), `check:balance`, suítes de navegador opcionais (Playwright) e `build` (119 páginas). **Nada disso cobre rede/multiplayer, porque não há rede.**

### 2.9 Problemas e dívidas conhecidas (honestidade da auditoria)

1. **Sem servidor de nenhum tipo** — qualquer recurso online exige infraestrutura nova e uma decisão de custo recorrente.
2. **Dois jogos, duas ilhas** — rápida e campanha têm saves, progressões e visuais separados; um hub/perfil precisa somar os dois sem fundir os saves.
3. **Balanceamento ainda imperfeito** — mesmo após o rules 3 (PR #6), a política automática de expansão vence 20/20 campanhas; fechar isso exige redesenho da economia dos rivais ou dos leilões, não só parâmetros.
4. **Sem testes em aparelhos reais** e sem certificação do YouTube Playables (documentado em `docs/ouro-playables.md`); APK Android é **debug**, sem assinatura de release.
5. **Campanha só em pt-BR**; i18n cobre só a rápida.
6. **Exploração no canvas depende de visão** — acessibilidade visual da campanha/rápida é parcial (há listas HTML alternativas na campanha).
7. Nenhuma telemetria/estatística agregada de jogadores — perfil e conquistas hoje seriam 100% locais.

---

## 3. Fase 1 (cont.) — Prompt master × o que já existe

Status: ✅ EXISTE · 🟡 EXISTE PARCIAL · ❌ NÃO EXISTE

| Exigência do prompt | Status | Evidência / lacuna |
|---|---|---|
| Menu principal unificado | 🟡 | Há diálogo inicial da rápida e link para a campanha; faltam Perfil, Mapas, Conquistas, Configurações, Créditos e Sair no mesmo hub |
| Jogar Online no menu | ❌ | Não há nada online (ver §5) |
| Campanha no menu | ✅ | Campanha completa é uma página própria |
| Seleção de Mapas (tela) | 🟡 | Concessões são escolhidas num diálogo; regiões são sequência fixa da campanha. Falta a tela visual com prévia, dificuldade, estados |
| Prévia visual de mapa | 🟡 | O renderer gera o terreno por semente — a prévia é gerável, mas não existe como componente de seleção |
| Dificuldade de mapa | 🟡 | Metas por concessão/região existem; não são exibidas como "dificuldade" numa seleção |
| Jogadores suportados por mapa | ❌ | Jogo é 1 jogador; campo só faria sentido com o multiplayer |
| Estados: desbloqueado/bloqueado/em progresso/concluído | 🟡 | Desbloqueio e conclusão existem nos saves (rápida: `unlocked`, `completed[3]`; campanha: temporada/região atual); "em progresso" existe como save ativo. Falta apresentar isso numa tela |
| Desbloqueio progressivo de mapas | ✅ | Concluir libera a próxima concessão; regiões avançam por temporada |
| Campanha: missões em sequência | ✅ | 10 temporadas × 5 regiões são as "missões" deste jogo |
| Objetivos principais/secundários | ✅ | Metas de lucro + medalhas (venda eficiente, aproveitamento), contratos opcionais |
| Dificuldade progressiva | ✅ | Metas, contratos e obstáculos sobem por região |
| Recompensas de campanha | ✅ | Medalhas viram patrimônio; fichas e tecnologias permanentes |
| Histórico de missões | ✅ | `campaign.history` por temporada + histórico da bolsa/banco |
| Salvamento automático / continuar / recomeçar missão | ✅ | Autosave validado nos dois modos; repetir a mesma semente existe na rápida; nova campanha com confirmação |
| Configurações: música/efeitos/volume | 🟡 | Liga/desliga na web; volumes 0–100 só no mobile/Android |
| Configurações: qualidade gráfica | 🟡 | Existe no mobile/Android (auto/30/60 fps, DPR); na web é fixa (DPR ≤ 2) |
| Configurações: resolução / tela cheia | ❌ | Layout é responsivo, mas não há opção de resolução nem botão de tela cheia |
| Configurações: idioma | 🟡 | pt-BR/en na rápida via host/ambiente; sem seletor na web; campanha sem tradução |
| Configurações: acessibilidade | 🟡 | Teclado, alvos 48 px, movimento reduzido, descrições; sem tela de opções |
| Configurações salvas localmente | ✅ | Preferências persistem nos envelopes e chaves próprias |
| Configurações sincronizadas com conta | ❌ | Não há conta |
| Perfil: nome/avatar | ❌ | Jogador não tem identidade |
| Perfil: nível/XP | ❌ | Não há XP nem níveis (há fichas, tecnologias e participações — moedas de progressão, não XP) |
| Perfil: vitórias/derrotas/partidas/tempo | 🟡 | Há conclusões, medalhas, melhor capital e históricos por modo; não há contadores unificados nem tempo de jogo |
| Perfil: mapas concluídos / estatísticas | 🟡 | Existem dentro de cada save; falta a tela que agrega |
| Conquistas | 🟡 | Medalhas por partida são o embrião; não há lista de conquistas de perfil (ex.: "primeira campanha", "1000 barris vendidos") |
| Progressão persistente | ✅ | Tudo persiste localmente com validação |
| Progressão validada por servidor (anti-trapaça online) | ❌ | Só faria sentido com conta/servidor (Fase 9) |
| Créditos | ❌ | Não há tela de créditos |
| Sair | 🟡 | "Sair" num jogo web = voltar ao blog/início; hoje não há esse botão no jogo |
| Multiplayer: servidor, salas, lobby, código de convite | ❌ | Nada implementado — ver §5 |
| Multiplayer: matchmaking, equipes | ❌ | E equipes **não têm encaixe natural** neste gameplay (gestão individual); o encaixe é competição por resultado — ver §5.1 |
| Multiplayer: reconexão, indicador de conexão, chat | ❌ | Dependem do servidor |
| Validação de resultados no servidor | ❌ | Mas a base técnica é favorável: simulação determinística reexecutável — ver §5.2 |

**Leitura da tabela:** das ~30 exigências, 7 já existem por completo, ~13 existem parcialmente (o trabalho é organizar/completar) e ~10 não existem — e quase todas as inexistentes pertencem ao bloco online/conta.

---

## 4. Fase 2 — Arquitetura atual (documentação)

```
console-do-jeff (Astro, estático — GitHub Pages)
├─ src/pages/jogos/petroleo.astro          → página da partida rápida (HTML/dialogs)
├─ src/pages/jogos/petroleo/campanha.astro → página da campanha
└─ public/jogos/petroleo/
   ├─ boot.js / game.js                    → orquestração da rápida
   ├─ modules/   (regras puras + render/input/áudio da rápida)
   │   config, terrain (sementes), simulation, persistence (v2), renderer,
   │   input, ui, music, i18n, platform (local/YouTube), gamepad
   ├─ enterprise/ (campanha)
   │   config, exploration, pipes, logistics, market, gas, simulation,
   │   campaign, rivals, progression, diagnostics (regras, sem DOM)
   │   persistence (v3), storage (3 slots/backup/import), renderer, app.js (UI)
   ├─ mobile/    → camada Android (áudio, gestos, qualidade, nativo)
   └─ style.css / enterprise/style.css
mobile/ (Capacitor) → APK Android com os mesmos assets, offline
scripts/ → suítes de teste e balanceamento que importam os módulos de regra
```

Pontos fortes a preservar: separação regra × apresentação; saves versionados com validação forte; versionamento de regras de balanceamento (`rules`) sem quebrar saves; testes puros rápidos; zero dependências de runtime.

---

## 5. Fase 3 — Planejamento: multiplayer (a decisão grande)

### 5.1 Que "multiplayer" combina com este jogo?

O Ouro do Subsolo é um jogo de **gestão em tempo cronometrado para 1 jogador**, sem unidades controladas em tempo real nem combate direto. Os formatos online honestos para ele, do mais simples ao mais complexo:

- **A. Competição assíncrona validada (recomendado para começar):** jogadores disputam **a mesma semente/mapa** (ex.: desafio semanal) ou campanhas paralelas; cada um joga no seu ritmo, localmente; ao terminar, o cliente envia **semente + registro de ações + resultado** e o **servidor reexecuta a simulação determinística** para conferir o resultado antes de aceitar no ranking. Salas aqui = grupos de desafio com código de convite; "lobby" = tela de participantes e resultados. Sem sincronização em tempo real, sem WebSocket obrigatório (HTTP basta), reconexão é trivial.
- **B. Disputa de campanha em salas (tempo real leve):** 2–4 jogadores na **mesma campanha-semente**, cada um na sua operação, com o servidor coordenando as fases compartilhadas (leilões de participações entre humanos, placar ao vivo por eventos). Exige WebSocket, lobby, reconexão e servidor mantendo o estado da sala — mas a simulação de cada operação continua local e validável por reexecução no encerramento de cada temporada.
- **C. Tempo real sincronizado (lockstep/eventos):** todos operando no mesmo campo ao mesmo tempo. **Não recomendado:** o gameplay não foi desenhado para campo compartilhado; seria, na prática, um jogo novo sobre o mesmo tema — viola a regra fundamental do prompt.

Matchmaking automático e equipes, pedidos no prompt, só fazem sentido a partir do formato B e com base de jogadores que hoje é zero; entram como etapa posterior, se houver demanda real.

### 5.2 Por que a validação no servidor é viável aqui

A simulação é determinística (sementes + passo fixo de 1/30 s) e os módulos de regra rodam em Node puro — as próprias suítes de balanceamento já reexecutam centenas de partidas fora do navegador. O desenho de validação: o cliente grava o **log de ações discretas** (comprar, perfurar, vender, aceitar contrato… cada uma marcada com o passo da simulação); o servidor roda a mesma simulação aplicando o log e compara o resultado final (caixa, barris, medalhas) com o enviado. Divergência = resultado rejeitado. Isso atende "não confiar nos resultados enviados pelo navegador" sem servidor autoritativo em tempo real. Custo: instrumentar a gravação do log nos dois modos (trabalho médio, sem mudar regras).

### 5.3 Arquitetura proposta (quando a Fase 9 for aprovada)

- **Servidor fino em Node** (novo diretório, fora do site estático): HTTP para contas/desafios/rankings + WebSocket (`ws` ou Socket.IO) apenas se o formato B for escolhido. Sem Redis e sem PostgreSQL no início: SQLite ou armazenamento do provedor basta para salas e rankings de um jogo deste tamanho; Postgres só se houver contas persistentes em escala — decisão pode ser adiada sem retrabalho grande.
- **Autenticação mínima:** apelido + código (sem senha guardada no cliente; nada sensível em localStorage). Conta com e-mail/senha é um degrau posterior e traz obrigações (recuperação, privacidade) que precisam de decisão explícita.
- **O site continua estático no GitHub Pages**; o cliente fala com o servidor por URL configurável. YouTube Playables e APK **não** participam do online (restrições de rede/CSP de cada plataforma) — o menu deles não exibe "Jogar Online".

### 5.4 Hospedagem do servidor — opções reais (verificado em 2026-12-07)

O GitHub Pages **não** roda servidor. Opções compatíveis com orçamento apertado:

| Opção | Custo | Limites que importam aqui |
|---|---|---|
| **Render — plano gratuito** | US$ 0 | Serviço web dorme após 15 min sem tráfego e leva ~1 min para acordar (primeira conexão lenta); 750 h/mês de instância por workspace; disco efêmero (estado precisa ficar em banco externo ou ser reconstruível); **Postgres gratuito expira em 30 dias**. Serve para protótipo/testes, não para "online" confiável |
| **Cloudflare Workers + Durable Objects — plano gratuito** | US$ 0 dentro das cotas | Cotas diárias do plano gratuito: 100 mil requisições/dia, 13 mil GB-s/dia, SQLite de 5 GB (somente objetos SQLite no gratuito); WebSocket com hibernação é o padrão recomendado e mensagens de saída são gratuitas. Exige escrever o servidor no modelo Workers/DO (não é um Node comum) — retrabalho de plataforma, mas custo zero real para pouco tráfego. Pago: Workers Paid a partir de US$ 5/mês |
| **Railway — Hobby** | **US$ 5/mês** (inclui US$ 5 de uso) | Node comum, WebSocket sem cerimônia, deploy simples; sem plano gratuito permanente (há crédito inicial de teste). Custo previsível e baixo |
| **Fly.io — pay-as-you-go** | Sem mensalidade; máquina mínima ~**US$ 2–6/mês** ligada direto | Sem plano gratuito para contas novas (desde 2024); você gerencia mais a máquina (Docker/flyctl); Postgres gerenciado deles é caro (a partir de US$ 38/mês) — usar SQLite/volume próprio no início |
| **Render — pago** | A partir de **US$ 7/mês** por serviço | Remove o sono do plano gratuito; somar banco se for Postgres deles |

**Recomendação:** protótipo do formato A em **Render gratuito ou Cloudflare** (custo zero, aceitando as limitações); se o modo online virar recurso oficial, **Railway Hobby (US$ 5/mês)** é o degrau pago mais simples para um servidor Node comum — **essa é uma decisão de custo recorrente do Jefferson e precisa ser tomada antes da Fase 9**, não durante.

---

## 6. Fase 3 (cont.) — Planejamento das telas, perfil e progressão (Fases 4–8)

### 6.1 Hub e navegação (Fases 4–5)

Nova página `src/pages/jogos/index.astro` (ou transformar a entrada da rápida) como **menu principal**: Jogar (rápida) · Campanha · Mapas · Perfil · Conquistas · Configurações · Créditos · Sair (volta ao blog). "Jogar Online" entra **desabilitado com o rótulo "em breve" apenas se a Fase 9 for aprovada** — pelas regras do prompt, nada de botão sem funcionalidade nem multiplayer simulado: antes da Fase 9, o item simplesmente não aparece. Fundo reaproveita o cenário em canvas já desenhado pelos renderers (terreno decorativo animado), mantendo a identidade visual verde-petróleo/latão atual.

As páginas atuais continuam sendo as telas de jogo; o hub só organiza a entrada e recebe as telas novas como páginas irmãs, sem reescrever `game.js` nem `enterprise/app.js`.

### 6.2 Seleção de mapas (Fase 6)

Página nova que lê os dois saves e monta os cartões dos **8 perfis** (3 concessões + 5 regiões): prévia em mini-canvas gerada pela própria geração de terreno com uma semente fixa de vitrine, nome, descrição (`novelty`/`tip` já existentes nos configs), meta de lucro como dificuldade, recursos (rocha/gás/gelo já estão nos configs), estado (desbloqueado/bloqueado/concluído/em progresso) vindo de `progress.unlocked/completed` (v2) e do slot ativo da campanha (v3). Clicar num cartão abre o modo correspondente já com o perfil selecionado (parâmetro de URL lido pelas páginas atuais — mudança pequena e localizada). Novos mapas futuros = novo item nos configs existentes, sem reescrever a tela.

### 6.3 Campanha (Fase 7) — já cumprida em essência

A campanha atual já tem missões em sequência, objetivos, recompensas, histórico, autosave, continuar e recomeçar. O trabalho da fase é de **integração**: expor o histórico e o progresso da campanha nas telas de Perfil/Mapas e padear a nomenclatura ("temporada/missão") na interface. Esforço pequeno.

### 6.4 Perfil, XP e conquistas (Fase 8)

Novo módulo local `public/jogos/petroleo/modules/profile.js` com envelope próprio versionado (ex.: `ouro-subsolo-profile-v1`), **sem tocar nos saves v2/v3**: ele **lê** os dois saves e agrega — nome e avatar (escolhidos pelo jogador, guardados só no perfil), partidas concluídas, medalhas totais, barris vendidos, campanhas vencidas, melhor capital, tempo de jogo (somatório registrado ao encerrar partidas — instrumentação pequena nos dois modos). **XP** = soma ponderada de feitos já registrados (conclusões, medalhas, temporadas, amostras); **nível** derivado do XP por tabela no próprio módulo. **Conquistas** = lista declarativa de ~15–20 feitos verificáveis a partir desses agregados (primeira conclusão, primeira campanha, 1.000 barris, vencer sem dívida etc.), avaliadas localmente ao abrir a tela e ao encerrar partidas. Tudo local e honesto: sem servidor, conquistas são cosméticas (o próprio documento registra isso); validação por servidor só na Fase 9+, reaproveitando o mesmo módulo de agregação.

### 6.5 Configurações (Fase 8)

Página nova que centraliza o que já existe espalhado, gravando **nas mesmas chaves atuais** (nada de migração): música/efeitos (liga/desliga e, na web, adotar os volumes 0–100 que o mobile já tem), qualidade gráfica na web (DPR/FPS, espelhando `mobile/experience.js`), tela cheia (Fullscreen API), idioma pt-BR/en onde houver tradução (rápida; campanha marcada como pt-BR até haver tradução), acessibilidade (movimento reduzido forçado, mira deslocada, vibração onde houver suporte). Sincronização com conta: **fora de escopo** até existir conta (Fase 9).

---

## 7. Plano de execução — Fases 4–12 adaptadas

Esforço: **P**equeno (dias) · **M**édio (1–2 semanas de sessões) · **G**rande (mês+ ou projeto próprio). Cada fase = branch + PR próprios, com as suítes atuais verdes antes/depois.

| Fase do prompt | Trabalho real neste projeto | Esforço | Arquivos principais |
|---|---|---|---|
| 4 — Menu principal | Hub novo (§6.1) ligando o que já existe | P | Novo `src/pages/jogos/index.astro` (+ CSS); link de volta nas 2 páginas atuais |
| 5 — Telas independentes | Formalizar navegação hub ↔ rápida ↔ campanha ↔ novas telas | P | Páginas Astro; `boot.js`/`app.js` só para ler parâmetro de entrada |
| 6 — Mapas e progressão | Tela de mapas (§6.2) sobre configs e saves atuais | M | Nova página + módulo de leitura de saves; configs ganham campos de vitrine |
| 7 — Campanha | Integração de histórico/progresso às telas novas (§6.3) | P | `enterprise/app.js` (exposição de leitura), telas novas |
| 8 — Perfil e configurações | Perfil+XP+conquistas locais (§6.4) e configurações centralizadas (§6.5) | M | Novo `modules/profile.js`, novas páginas, instrumentação de tempo de jogo em `game.js`/`enterprise/app.js` |
| 9 — Arquitetura multiplayer | Servidor novo + log de ações + validação por reexecução; formato A primeiro (§5) | **G** | Diretório novo `server/` (fora do site), `modules/` e `enterprise/` ganham gravação de log de ações |
| 10 — Testes multiplayer | Suítes de servidor (salas, validação, resultados adulterados), teste com 2 clientes | M–G | Novos `scripts/check-petroleo-online*.mjs` |
| 11 — Otimização/responsividade | Revisão das telas novas nos tamanhos já testados (360×640 a desktop) | P | CSS das telas novas |
| 12 — Testes finais e documentação | Rodar todas as suítes + atualizar README/docs | P | `docs/`, README do jogo |

Ordem sugerida: **4 → 5 → 6 → 8 → 7** (a 7 é quase só integração e rende mais depois que perfil/mapas existem), **11–12 contínuas**, e **9–10 somente após a decisão de hospedagem/custo** (§5.4) — são um projeto à parte, não uma fase comum.

---

## 8. Riscos técnicos

1. **Custo recorrente e dependência de plataforma** (multiplayer): todo provedor gratuito tem sono, cota ou expiração; trocar depois exige portar o servidor. Mitigação: servidor fino, estado mínimo, formato A antes do B.
2. **Versionamento da simulação × validação:** se as regras mudarem (novo `rules`), logs antigos precisam declarar a versão e o servidor precisa reexecutar **naquela** versão — o projeto já versiona regras nos saves; o log deve herdar o mesmo cuidado.
3. **Trapaça residual:** reexecução valida o resultado de uma partida, mas não impede bots jogando bem; rankings sérios precisariam de limites de envio e detecção — fora do escopo inicial, registrado para não prometer o que não há.
4. **Duas plataformas sem online:** Playables e APK não podem falar com o servidor; manter o online só na web evita prometer paridade impossível hoje.
5. **Fragmentação de preferências:** configurações vivem em 3 lugares (v2, mobile, chaves próprias); a Fase 8 centraliza a **interface**, não o armazenamento — tentar unificar o armazenamento quebraria saves e o pacote Playables.
6. **Escopo do prompt × orçamento:** o prompt descreve um produto com equipe; executado por sessões com um agente, as Fases 4–8 são realistas, a 9–10 são um segundo projeto. Tentar tudo de uma vez colocaria em risco o jogo que já funciona.

---

## 9. Decisões pendentes do Jefferson (antes das próximas fases)

1. **Aprovar este plano** (ou ajustar a ordem) — libera as Fases 4–8.
2. **Multiplayer: qual formato?** A (desafios assíncronos validados — recomendado), B (salas com leilões entre humanos) ou adiar o online e fazer só 4–8 agora?
3. **Hospedagem/custo do servidor:** protótipo gratuito (Render free com sono de ~1 min, ou Cloudflare dentro das cotas) e, se virar oficial, autoriza **US$ 5/mês** (Railway) ou prefere permanecer em opções de custo zero com limitações?
4. **Conta de jogador:** apelido local/sem conta nas primeiras fases (recomendado) ou já quer login com e-mail quando o servidor existir?
5. **"Jogar Online" no menu antes do servidor existir:** manter fora do menu até funcionar de verdade (recomendado, segue a regra de não criar botão sem função) ou exibir como "em breve"?
6. **Prioridade pós-Fases 4–8:** multiplayer (Fase 9) ou os pendentes já conhecidos do jogo atual (testes em aparelhos reais, APK release assinado, certificação Playables, balanceamento residual da expansão)?

---

## 10. Arquivos

**Criado por esta auditoria:** apenas este documento (`docs/ouro-evolucao-auditoria.md`).

**Seriam modificados/criados nas fases seguintes** (nenhum agora): ver tabela da §7. Nenhum arquivo existente precisa ser apagado ou substituído em nenhuma fase proposta; toda a evolução é aditiva sobre a arquitetura atual.

---

## 11. Status das fases (atualizado em 2026-12-07, na Fase 7)

| Fase | Status | Entrega |
|---|---|---|
| 4 — Menu principal (hub) | ✅ Concluída | PR #8 (merge `f1ee3fe`) |
| 5 — Telas independentes / navegação | ✅ Concluída | PR #9 (merge `99f0d09`) |
| 6 — Mapas e progressão | ✅ Concluída | PR #9 (merge `99f0d09`) |
| 8 — Perfil, XP, conquistas e configurações | ✅ Concluída | PR #10 (merge `f33d907`) |
| 7 — Campanha (integração) | ✅ Concluída | Neste PR: histórico da campanha exposto no Perfil (temporada/região atuais, histórico por temporada e desfecho pelo ranking oficial), progresso por região nos cartões de Mapas (temporadas jogadas e melhor resultado, do `history[]` do save ativo) e nomenclatura "temporadas (missões da campanha)" padronizada nas telas novas e nos textos de interface da campanha |
| 9 — Arquitetura multiplayer | ⏳ Pendente | Projeto à parte: depende das decisões de formato e hospedagem do Jefferson (§5 e §9, itens 2–5) |
| 10 — Testes multiplayer | ⏳ Pendente | Junto com a Fase 9 |
| 11 — Otimização e responsividade | 🔁 Contínua | Aplicada a cada fase entregue |
| 12 — Testes finais e documentação | 🔁 Contínua | Suítes `check:*` verdes a cada fase; esta seção registra o andamento |

**Com a Fase 7, o bloco offline do plano está fechado**: hub, mapas, perfil, conquistas, configurações e a integração da campanha estão no ar, tudo somente-leitura sobre os saves v2/v3 existentes. Restam apenas as Fases 9–10 (multiplayer), que são um projeto à parte e só começam após a decisão de formato/hospedagem.
