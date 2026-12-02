# Forja de Skins

App para criar skins de Minecraft com IA. Você descreve o personagem ("capivara de moletom laranja e boné virado para trás") e o Claude desenha a textura 64×64, que aparece num boneco 3D enquanto está sendo escrita. Depois dá para retocar pixel a pixel, pedir ajustes ("deixe o cabelo azul") e baixar o PNG pronto para o jogo.

## Como rodar

Precisa do Node.js 18 ou mais novo e de uma chave da API do Claude (console.anthropic.com).

```bash
cd forja-de-skins
npm install
ANTHROPIC_API_KEY=sk-ant-... npm start
```

Abra http://localhost:3000. A chave fica só no servidor; a página nunca a vê.

Variáveis opcionais: `PORT` (padrão 3000) e `SKIN_MODEL` (padrão `claude-opus-5-5`).

## O que o app faz

- **Gerar com IA**: escolha "Rápida" ou "Caprichada" (o Claude pensa mais e demora um pouco mais). O boneco é pintado face por face conforme a resposta chega; o botão Parar interrompe.
- **Ajustar**: manda a skin atual (inclusive o que você pintou à mão) com um pedido de mudança, e a IA devolve a skin inteira alterada.
- **Boneco 3D**: arraste para girar; botões para girar sozinho, andar e mostrar ou esconder a camada externa. Sem WebGL ou sem internet para carregar o visualizador, mostra frente e costas em 2D.
- **Editor de pixels**: pincel, balde (preenche dentro da face), conta-gotas e borracha (só apaga a camada externa, porque a base precisa ser opaca). Desfazer e refazer com Ctrl+Z / Ctrl+Shift+Z.
- **Arquivos**: baixar o PNG, importar um PNG de skin (64×64 ou o formato antigo 64×32) e uma galeria guardada no navegador.

## Como funciona

Gerar a imagem inteira de uma vez costuma sair errado, porque o layout da textura de skin é bem específico. Por isso o Claude não desenha a imagem: ele escreve a skin num formato de texto, uma face por vez, com uma paleta de cores:

```
nome: Pirata do Mar Verde
cor a #E8B48C pele
cor c #B3262E bandana
[head.front]
cccccccc
...
```

O app lê esse texto enquanto ele chega e monta a textura em `public/skin.js`, que sabe onde cada face (cabeça, tronco, braços, pernas e as camadas externas) fica no PNG. O que a IA não manda é deduzido: o braço e a perna esquerdos viram o espelho dos direitos, e uma face lateral que faltar é completada a partir da frente.

| Arquivo | Papel |
|---|---|
| `server.js` | Servidor Node sem framework: entrega a página e repassa `POST /api/gerar` ao Claude em streaming |
| `public/index.html` | A interface inteira (palco 3D, painel da IA, editor, galeria) |
| `public/skin.js` | Layout da textura, leitura do formato de texto, espelhamento, exportação de volta para texto |
| `public/prompt.js` | As instruções enviadas ao Claude, usadas pelo servidor e pela versão Artifact |
| `public/exemplo.js` | A skin de exemplo desenhada à mão que aparece na primeira vez |
| `test/skin.test.js` | Testes do layout e da ida e volta texto → textura → texto |

O servidor usa o SDK oficial (`@anthropic-ai/sdk`) com o modelo Claude Opus 5.5, esforço `medium` na qualidade rápida e `high` na caprichada, e o fallback do lado do servidor ligado: se o modelo recusar um pedido, a API tenta um modelo de reserva na mesma chamada. Para desligar, remova `betas` e `fallbacks` em `server.js`.

A mesma página também roda como Artifact no claude.ai: lá ela usa a conta do Claude de quem está vendo (pedindo permissão na primeira vez) em vez do servidor.

O visualizador 3D é o [skinview3d](https://github.com/bs-community/skinview3d) 3.1.0, carregado do jsDelivr.

## Testes

```bash
npm test
```

## Limitações

- Gera só o modelo clássico (braços de 4 px). Skins "slim" importadas abrem, mas os braços ficam deslocados.
- A IA às vezes erra a orientação de alguma face lateral ou deixa a nuca diferente da frente. O ajuste por texto ou o editor resolvem.
- Cada geração gasta créditos da API: alguns milhares de tokens de saída por skin, contando o raciocínio do modelo.

Projeto de fã, sem ligação com a Mojang ou a Microsoft.
