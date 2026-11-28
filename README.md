# Fôrma Quicharia

Landing page de uma quicharia fictícia em Pinheiros, São Paulo. Uma única ação principal: encomendar uma quiche inteira.

## A quiche

A quiche do topo é renderizada em 3D no navegador (WebGL, `js/quiche.js`), sem fotos:

- casca de massa com a borda canelada da fôrma de 24 cm, dourada nas pontas e mais clara na base;
- creme de ovos com manchas de gratinado e brilho úmido;
- uma fatia já cortada, mostrando o creme por dentro, o fundo de massa e o recheio;
- sombra suave projetada no fundo amarelo.

Ela continua tremendo como na versão anterior: o centro balança e a borda fica firme. Isso acontece ao abrir a página, ao tocar nela e ao trocar de sabor. Cada sabor tem um recheio próprio (alho poró, bacon, cogumelos, abóbora com gorgonzola, espinafre com ricota), e a troca entre eles é animada.

A página tem um único tema, claro, com fundo manteiga `#FFEAB0`.

Em GPUs mais fracas a animação roda numa resolução menor e o quadro parado volta à nitidez total. Sem WebGL, a página mostra uma imagem pronta da quiche (`img/quiche-*.webp`), que também aparece enquanto o shader compila.

## Estrutura da página

1. Navegação flutuante com a seção atual marcada. No celular, menu em tela cheia.
2. Topo: título, chamada "Encomendar uma inteira" e a quiche 3D.
3. Cardápio de hoje: escolher um sabor troca o recheio da quiche.
4. Frase de destaque que acende palavra por palavra ao rolar.
5. Como assamos: as quatro etapas, cada uma com o resultado que entrega.
6. Depoimentos.
7. Encomendas: como funciona em três passos e o formulário que monta a mensagem para o WhatsApp.
8. Dúvidas frequentes, também marcadas com dados estruturados `FAQPage`.
9. Chamada final, com a mesma ação do topo.

Páginas extras: `privacidade.html`, `termos.html` e `404.html`.

## WhatsApp

O contato da loja é o WhatsApp (11) 96786-7418, e as chamadas aparecem pela página toda: no topo, no menu, depois do cardápio, depois dos depoimentos, nas dúvidas, na chamada final, no rodapé e num botão flutuante. O botão flutuante aparece depois do topo e some na seção de encomendas, que já tem o próprio botão.

No formulário, "Enviar pelo WhatsApp" abre a conversa com a mensagem do pedido já escrita (sabor, quantidade, dia e total). "Copiar mensagem" continua disponível.

Para trocar o número, mude a constante `WHATSAPP` em `js/site.js` e os links `wa.me` em `index.html`, `privacidade.html` e `termos.html`.

## Sistema visual

Todo valor visual sai de tokens definidos em `css/site.css`:

- **Cores em duas camadas:** `Core Colors` (paletas brutas) e `Color System` (papéis como `surface`, `text`, `border`, `action`), num tema claro com fundo `#FFEAB0`.
- **Tipografia:** Manrope, hospedada no próprio site, com estilos nomeados (`heading-1`, `body-3`, `button-md`, `caption-2`…) na escala do Tailwind.
- **Espaçamento e raios:** só os valores da tabela de tokens.
- **Movimento:** curva `cubic-bezier(0.22, 1, 0.36, 1)`, respeitando a preferência por menos movimento.
- **Ícones:** Phosphor, embutidos como sprite SVG.

Os mesmos tokens estão em `design/tokens.json` (formato W3C Design Tokens), para importar como variáveis e estilos no Figma com um plugin de importação de tokens.

## Arquivos

```
index.html          página principal
privacidade.html    política de privacidade
termos.html         termos de uso
404.html            página não encontrada
css/site.css        tokens e estilos
js/quiche.js        renderizador 3D da quiche
js/site.js          cardápio, formulário, menu e animações
fonts/              Manrope (licença OFL)
img/                imagens da quiche, ícones e imagem de compartilhamento
design/tokens.json  tokens para o Figma
```

## Rodar localmente

As fontes não carregam abrindo o arquivo direto (`file://`). Use um servidor local:

```
python3 -m http.server 8000
```

e abra `http://localhost:8000`.

## Antes de publicar como negócio real

- Os depoimentos são exemplos. Troque por avaliações reais.
- `og:image` usa um caminho relativo. Troque pela URL completa do domínio para a prévia funcionar nas redes sociais.
- Revise a política de privacidade e os termos com as regras reais da loja.
