(function () {
  'use strict';

  var SABORES = [
    { id: 'alho-poro', nome: 'Alho poró e gruyère', desc: 'Alho poró refogado devagar na manteiga até ficar adocicado, com gruyère curado gratinado por cima.', fatia: 24, inteira: 170 },
    { id: 'lorraine', nome: 'Lorraine', desc: 'Bacon defumado em cubos, cebola e noz moscada. A receita clássica da casa.', fatia: 26, inteira: 185 },
    { id: 'cogumelos', nome: 'Cogumelos e tomilho', desc: 'Shiitake e paris salteados, tomilho fresco e queijo meia cura.', fatia: 25, inteira: 178 },
    { id: 'abobora', nome: 'Abóbora e gorgonzola', desc: 'Cabotiá assada em cubos, gorgonzola esfarelado e folhas de sálvia.', fatia: 24, inteira: 170 },
    { id: 'espinafre', nome: 'Espinafre e ricota', desc: 'Espinafre, ricota fresca e raspas de limão siciliano.', fatia: 22, inteira: 155 }
  ];

  var raiz = document.documentElement;
  var WHATSAPP = '5511967867418';
  var FONE = '(11) 96786-7418';
  var linkWhats = function (texto) { return 'https://wa.me/' + WHATSAPP + '?text=' + encodeURIComponent(texto); };
  var mqReduz = window.matchMedia('(prefers-reduced-motion: reduce)');
  var reduz = mqReduz.matches;
  var reais = function (v) { return 'R$ ' + v.toLocaleString('pt-BR'); };
  var icone = function (nome, classe) {
    return '<svg class="' + (classe || 'icone-sm') + '" aria-hidden="true"><use href="#i-' + nome + '"/></svg>';
  };

  /* ---------- Navegação ---------- */
  var alternar = document.querySelector('.nav-alternar');
  var painel = document.getElementById('painel');
  function abrirMenu(abrir) {
    raiz.classList.toggle('nav-aberta', abrir);
    alternar.setAttribute('aria-expanded', String(abrir));
    alternar.setAttribute('aria-label', abrir ? 'Fechar menu' : 'Abrir menu');
    raiz.style.overflow = abrir ? 'hidden' : '';
    if (abrir) {
      painel.removeAttribute('inert');
      var primeiro = painel.querySelector('a');
      if (primeiro) setTimeout(function () { primeiro.focus({ preventScroll: true }); }, 60);
    } else {
      painel.setAttribute('inert', '');
    }
  }
  painel.setAttribute('inert', '');
  alternar.addEventListener('click', function () { abrirMenu(!raiz.classList.contains('nav-aberta')); });
  painel.addEventListener('click', function (e) { if (e.target.closest('a')) abrirMenu(false); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && raiz.classList.contains('nav-aberta')) { abrirMenu(false); alternar.focus(); }
  });
  window.matchMedia('(min-width: 900px)').addEventListener('change', function (e) { if (e.matches) abrirMenu(false); });

  // Seção atual marcada no menu
  var links = Array.prototype.slice.call(document.querySelectorAll('.nav-links a, .painel a:not(.botao)'));
  var secoes = ['cardapio', 'como-assamos', 'encomendas', 'duvidas'].map(function (id) { return document.getElementById(id); });
  function marcar(id) {
    links.forEach(function (a) {
      if (a.getAttribute('href') === '#' + id) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
  }
  if ('IntersectionObserver' in window) {
    var visiveis = new Map();
    var espiao = new IntersectionObserver(function (entradas) {
      entradas.forEach(function (en) { visiveis.set(en.target.id, en.isIntersecting); });
      var atualId = null;
      secoes.forEach(function (s) { if (visiveis.get(s.id)) atualId = s.id; });
      marcar(atualId);
    }, { rootMargin: '-40% 0px -55% 0px' });
    secoes.forEach(function (s) { espiao.observe(s); });
  }

  /* ---------- Revelação ao rolar, uma vez por seção ---------- */
  var revelar = document.querySelectorAll('.revelar');
  if ('IntersectionObserver' in window) {
    var obsRevelar = new IntersectionObserver(function (entradas) {
      entradas.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('visivel'); obsRevelar.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    revelar.forEach(function (el) {
      if (el.getBoundingClientRect().top < window.innerHeight) return;
      el.classList.add('aguarda');
      obsRevelar.observe(el);
    });
  } else {
    revelar.forEach(function (el) { el.classList.add('visivel'); });
  }

  /* ---------- Frase: cada palavra acende ao cruzar a linha ---------- */
  var frase = document.getElementById('frase');
  if (frase) {
    (function partir(no) {
      Array.prototype.slice.call(no.childNodes).forEach(function (filho) {
        if (filho.nodeType === 3) {
          var frag = document.createDocumentFragment();
          filho.textContent.split(/(\s+)/).forEach(function (pedaco) {
            if (!pedaco) return;
            if (/^\s+$/.test(pedaco)) { frag.appendChild(document.createTextNode(pedaco)); return; }
            var s = document.createElement('span');
            s.className = 'palavra';
            s.textContent = pedaco;
            frag.appendChild(s);
          });
          no.replaceChild(frag, filho);
        } else if (filho.nodeType === 1) {
          partir(filho);
        }
      });
    })(frase);
    var palavras = frase.querySelectorAll('.palavra');
    if ('IntersectionObserver' in window && !reduz) {
      var obsPalavra = new IntersectionObserver(function (entradas) {
        entradas.forEach(function (en) {
          var acima = en.rootBounds && en.boundingClientRect.top < en.rootBounds.top;
          en.target.classList.toggle('acesa', en.isIntersecting || !!acima);
        });
      }, { rootMargin: '0px 0px -38% 0px', threshold: 1 });
      palavras.forEach(function (p) { obsPalavra.observe(p); });
    } else {
      palavras.forEach(function (p) { p.classList.add('acesa'); });
    }
  }

  /* ---------- Cardápio e seleção de sabor ---------- */
  var lista = document.getElementById('sabores');
  lista.innerHTML = SABORES.map(function (s, i) {
    return '<li><button type="button" class="sabor" data-i="' + i + '" aria-pressed="' + (i === 0) + '">' +
      '<span class="sabor-topo"><span class="sabor-marca" aria-hidden="true"></span><span class="sabor-nome">' + s.nome + '</span></span>' +
      '<span class="sabor-preco">' + reais(s.fatia) + ' <small>a fatia</small></span>' +
      '<span class="sabor-desc">' + s.desc + '</span>' +
      '<span class="sabor-inteira">Inteira ' + reais(s.inteira) + '</span>' +
      '</button></li>';
  }).join('');
  var atalhos = document.getElementById('atalhos');
  atalhos.innerHTML = SABORES.map(function (s, i) {
    return '<button type="button" class="atalho" data-i="' + i + '" aria-pressed="' + (i === 0) + '">' + s.nome + '</button>';
  }).join('');
  var botoes = Array.prototype.slice.call(document.querySelectorAll('.sabor, .atalho'));
  botoes.forEach(function (b) { b.addEventListener('click', function () { selecionar(+b.dataset.i); }); });

  var sel = document.getElementById('pedido-sabor');
  sel.innerHTML = SABORES.map(function (s, i) { return '<option value="' + i + '">' + s.nome + ' · ' + reais(s.inteira) + '</option>'; }).join('');
  sel.addEventListener('change', function () { selecionar(+sel.value); });

  var legendaNome = document.getElementById('legenda-nome');
  var legendaPreco = document.getElementById('legenda-preco');
  var palco = document.getElementById('palco');
  var vitrine = document.getElementById('vitrine');
  var atual = 0;

  /* ---------- A quiche ---------- */
  var quiche = null;
  var poster = vitrine.querySelector('img');
  function posterPronto() { vitrine.classList.add('poster-ok'); }
  if (poster.complete && poster.naturalWidth) posterPronto();
  else poster.addEventListener('load', posterPronto);

  function balancar(amp, dx, dy) { if (quiche) quiche.balancar(amp, dx, dy); }

  function iniciarQuiche() {
    if (!window.FormaQuiche) return semQuiche();
    quiche = window.FormaQuiche.criar(document.getElementById('quiche'), {
      reduzMovimento: reduz,
      aoPrimeiroQuadro: function () {
        vitrine.classList.add('quiche-pronta');
        if (!reduz) setTimeout(function () { balancar(0.055, 1, 0.1); }, 450);
      }
    });
    if (!quiche) return semQuiche();
    if (atual !== 0) quiche.sabor(SABORES[atual].id);
  }
  function semQuiche() {
    palco.setAttribute('aria-disabled', 'true');
    palco.style.cursor = 'default';
    document.getElementById('dica').hidden = true;
  }
  // A compilação do shader fica para depois da primeira pintura.
  requestAnimationFrame(function () { setTimeout(iniciarQuiche, 0); });

  mqReduz.addEventListener && mqReduz.addEventListener('change', function (e) {
    reduz = e.matches;
    if (quiche) quiche.reduzirMovimento(reduz);
  });

  palco.addEventListener('click', function (e) {
    if (!quiche) return;
    if (e.detail === 0) { balancar(0.06, 1, 0.2); return; }
    var r = palco.getBoundingClientRect();
    var dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    balancar(0.065, dx || 1, -dy);
  });
  var ultimo = null, ultimoToque = 0;
  palco.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse' || !quiche) return;
    var agora = performance.now();
    if (ultimo) {
      var dt = Math.max(16, agora - ultimo.t);
      var vx = (e.clientX - ultimo.x) / dt, vy = (e.clientY - ultimo.y) / dt;
      var vel = Math.hypot(vx, vy);
      if (vel > 0.9 && agora - ultimoToque > 380) {
        ultimoToque = agora;
        balancar(Math.min(0.03, vel * 0.012), vx, -vy);
      }
    }
    ultimo = { x: e.clientX, y: e.clientY, t: agora };
  });
  palco.addEventListener('pointerleave', function () { ultimo = null; });

  function selecionar(i) {
    if (i === atual) { balancar(0.045, 1, 0.15); return; }
    atual = i;
    var s = SABORES[i];
    if (quiche) { quiche.sabor(s.id); balancar(0.05, 1, 0.15); }
    botoes.forEach(function (b) { b.setAttribute('aria-pressed', String(+b.dataset.i === i)); });
    legendaNome.textContent = s.nome;
    legendaPreco.textContent = reais(s.fatia) + ' a fatia · ' + reais(s.inteira) + ' a inteira';
    palco.setAttribute('aria-label', 'Balançar a quiche de ' + s.nome.toLowerCase());
    sel.value = String(i);
    atualizarPedido();
  }

  /* ---------- Encomenda ---------- */
  var qtd = 1;
  var qtdEl = document.getElementById('qtd');
  var menos = document.getElementById('qtd-menos');
  var mais = document.getElementById('qtd-mais');
  var dataIn = document.getElementById('pedido-data');
  var erroEl = document.getElementById('pedido-erro');
  var erroTexto = document.getElementById('pedido-erro-texto');
  var totalEl = document.getElementById('pedido-total');
  var msgEl = document.getElementById('pedido-mensagem');
  var copiar = document.getElementById('copiar');
  var enviar = document.getElementById('enviar-whatsapp');
  var status = document.getElementById('copiar-status');
  var fmtDia = new Intl.DateTimeFormat('pt-BR', { weekday: 'long' });
  var fmtData = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long' });

  function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  var amanha = (function () { var d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + 1); return d; })();
  var primeiroDia = (function () { var d = new Date(amanha); if (d.getDay() === 1) d.setDate(d.getDate() + 1); return d; })();
  dataIn.min = ymd(amanha);
  dataIn.value = ymd(primeiroDia);

  function lerData() {
    if (!dataIn.value) return null;
    var p = dataIn.value.split('-').map(Number);
    return new Date(p[0], p[1] - 1, p[2]);
  }

  function atualizarPedido() {
    var s = SABORES[atual];
    var total = qtd * s.inteira;
    qtdEl.textContent = qtd;
    menos.disabled = qtd <= 1;
    mais.disabled = qtd >= 6;
    totalEl.textContent = reais(total);
    status.textContent = '';

    var d = lerData();
    var erro = '';
    if (!d) erro = 'Escolha o dia da retirada.';
    else if (d < amanha) erro = 'Precisamos de um dia de antecedência. Escolha uma data a partir de ' + fmtData.format(primeiroDia) + '.';
    else if (d.getDay() === 1) erro = 'A loja fecha às segundas. Escolha outro dia para a retirada.';

    erroEl.hidden = !erro;
    erroTexto.textContent = erro;
    dataIn.setAttribute('aria-invalid', String(!!erro));
    msgEl.hidden = !!erro;
    copiar.disabled = !!erro;
    enviar.setAttribute('aria-disabled', String(!!erro));
    if (erro) return;

    var prep = (d.getDay() === 0 || d.getDay() === 6) ? 'no' : 'na';
    var unidade = qtd > 1 ? 'quiches inteiras' : 'quiche inteira';
    msgEl.textContent = 'Olá! Quero encomendar ' + qtd + ' ' + unidade + ', sabor ' + s.nome.toLowerCase() +
      ', para retirar ' + prep + ' ' + fmtDia.format(d) + ', ' + fmtData.format(d) + '. Total: ' + reais(total) + '.';
    enviar.href = linkWhats(msgEl.textContent);
  }

  enviar.addEventListener('click', function (e) {
    if (enviar.getAttribute('aria-disabled') === 'true') {
      e.preventDefault();
      dataIn.focus();
      return;
    }
    mostrarStatus('A conversa com a loja abre em outra aba, com a mensagem pronta. Se nada abrir, copie o texto e envie para ' + FONE + '.', 'chat-circle-text');
  });

  menos.addEventListener('click', function () { if (qtd > 1) { qtd--; atualizarPedido(); } });
  mais.addEventListener('click', function () { if (qtd < 6) { qtd++; atualizarPedido(); } });
  dataIn.addEventListener('change', atualizarPedido);
  dataIn.addEventListener('input', atualizarPedido);

  function mostrarStatus(texto, nomeIcone) {
    status.innerHTML = icone(nomeIcone) + '<span></span>';
    status.lastChild.textContent = texto;
  }

  document.getElementById('pedido').addEventListener('submit', function (e) {
    e.preventDefault();
    atualizarPedido();
    if (copiar.disabled) { dataIn.focus(); return; }
    var texto = msgEl.textContent;
    var ok = function () { mostrarStatus('Mensagem copiada. Cole no WhatsApp da loja ou mostre no balcão.', 'check-circle'); };
    var falha = function () {
      var faixa = document.createRange();
      faixa.selectNodeContents(msgEl);
      var s = window.getSelection();
      s.removeAllRanges();
      s.addRange(faixa);
      mostrarStatus('A cópia automática não funcionou neste navegador. O texto ficou selecionado para você copiar.', 'warning-circle');
    };
    try { navigator.clipboard.writeText(texto).then(ok, falha); } catch (err) { falha(); }
  });

  atualizarPedido();

  /* ---------- Botão flutuante do WhatsApp ---------- */
  // Aparece depois do topo e some na seção de encomendas, que já tem o próprio botão.
  if ('IntersectionObserver' in window) {
    var heroVisivel = true, encomendaVisivel = false;
    var atualizarZap = function () { raiz.classList.toggle('zap-visivel', !heroVisivel && !encomendaVisivel); };
    new IntersectionObserver(function (en) { heroVisivel = en[0].isIntersecting; atualizarZap(); }).observe(document.querySelector('.hero'));
    new IntersectionObserver(function (en) { encomendaVisivel = en[0].isIntersecting; atualizarZap(); }, { rootMargin: '-20% 0px -20% 0px' }).observe(document.getElementById('encomendas'));
  } else {
    raiz.classList.add('zap-visivel');
  }

  document.getElementById('ano').textContent = String(new Date().getFullYear());
})();
