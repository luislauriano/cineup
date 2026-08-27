# CineUP - Extensao para Chrome

> Integra o conteudo do **Odysee** diretamente na **Kick**, sem sair da pagina.

---

## O que e?

**CineUP** e uma extensao para Chrome que injeta automaticamente o player do Odysee na pagina de um canal da Kick. Quando o streamer esta ao vivo no Odysee, voce assiste a live. Quando esta offline, o video mais recente do canal e exibido no lugar - tudo sem precisar abrir uma nova aba.

---

## Funcionalidades

- Deteccao de live - verifica automaticamente se o canal esta ao vivo no Odysee antes de carregar o video mais recente
- Player integrado - carrega o video ou live do Odysee diretamente na pagina da Kick
- Modo Mini Cam - assista ao Odysee com a Kick em uma janelinha sobreposta ao mesmo tempo
- Alternancia de visualizacao - botao flutuante para alternar entre Mini Cam e Kick
- Configuravel - defina qualquer canal da Kick e do Odysee pelo popup da extensao
- Preview de status - o popup mostra em tempo real se o canal do Odysee esta ao vivo ou o titulo do ultimo video

---

## Como funciona

Ao acessar kick.com/<canal>, a extensao:

1. Verifica se voce esta na pagina do canal configurado
2. Consulta a API do Odysee para checar se o canal esta ao vivo
3. Se estiver ao vivo, injeta a live. Se nao, carrega o video mais recente
4. Um botao flutuante permite alternar entre Mini Cam (Odysee + Kick) e Kick em tela cheia

---

## Modos de visualizacao

| Modo | Descricao |
|------|-----------|
| **Mini Cam** | Odysee em tela cheia + Kick em miniatura sobreposta |
| **Kick** | Kick em tela cheia, player do Odysee oculto |

---

## Instalacao (modo desenvolvedor)

1. Clone ou baixe este repositorio
2. Acesse chrome://extensions no Chrome
3. Ative o **Modo do desenvolvedor** (canto superior direito)
4. Clique em **Carregar sem compactacao** e selecione a pasta do projeto
5. Clique no icone da extensao para configurar seus canais

---

## Configuracao

Clique no icone da extensao na barra do Chrome para abrir o popup:

- **Canal da Kick** - nome do canal (ex: jeielup)
- **Canal do Odysee** - nome do canal com @ (ex: @jeielup:a)
- **Ativar/Desativar** - toggle para ligar ou desligar a extensao

Apos salvar, a extensao atualiza automaticamente na proxima visita ao canal.

---

## Estrutura do projeto

`
cineup/
manifest.json       # Configuracoes da extensao (MV3)
background.js       # Service worker - busca dados da API do Odysee
content.js          # Script injetado na Kick - logica principal
content.css         # Estilos injetados na pagina da Kick
popup.html          # Interface do popup
popup.js            # Logica do popup
popup.css           # Estilos do popup
rules.json          # Regras de rede (declarativeNetRequest)
icon.png            # Icone da extensao
`

---

## Tecnologias

- **Chrome Extensions API** (Manifest V3)
- **Odysee API** (pi.na-backend.odysee.com) - busca de videos e lives
- **Odysee Live API** (pi.odysee.live) - verificacao de live em tempo real
- **Chrome Storage API** - persistencia das configuracoes
- **Chrome declarativeNetRequest** - regras de rede para compatibilidade de CORS

---

## Licenca

MIT