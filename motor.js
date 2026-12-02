/*
 * Motor do Painel de Métricas MK6 fora do Claude.
 *
 * Dentro do Claude, o painel roda sobre o motor do Claude, que lê os dados,
 * executa os cálculos (dash.calc), desenha as partes (dash.draw) e cuida dos
 * filtros (dash.params). Este arquivo faz o mesmo papel num site comum:
 *  - lê os arquivos do painel em /painel (sem alterá-los);
 *  - lê os números em /dados (periodos.json, linhas.json, params.json);
 *  - oferece ao painel as mesmas funções que ele usa no Claude.
 *
 * Os números vêm da função /api/dados (netlify/functions/dados.mjs), que guarda
 * o que é salvo na seção "Atualizar dados" no armazenamento do Netlify.
 * Para salvar, a página pede a senha de edição (variável EDITOR_SENHA no Netlify).
 * Sem a função (site aberto num servidor comum), o painel lê /dados e não grava.
 */
(function () {
  'use strict';

  var PASTA_PAINEL = 'painel/';
  var FONTES = {
    periodos: 'dados/periodos.json',
    linhas_salvas: 'dados/linhas.json',
  };
  var ARQUIVO_PARAMS = 'dados/params.json';
  var API_DADOS = 'api/dados';
  // Coleção do banco (como o painel chama) → fonte de dados do painel
  var COLECAO_FONTE = {
    'data/painel/linhas': 'linhas_salvas',
    'data/painel/periodos': 'periodos',
  };
  var CHAVE_SENHA = 'mk6-painel-senha';
  var gravavel = false;

  var fontes = {};
  var calcs = [];
  var calcPorId = {};
  var resultados = {};
  var desenhos = {};
  var estados = new WeakMap();
  var desenhados = new WeakSet();
  var larguras = new WeakMap();
  var ouvintes = [];
  var padroes = {};
  var parametros = {};
  var iniciado = false;
  var assinaturas = {};
  // Cada desenho é refeito quando muda algum dado que ele leu (como no Claude).
  var PARAMS_ID = '\u0000params';
  var dependencias = new WeakMap();
  var leituras = null;

  function copia(obj) { return JSON.parse(JSON.stringify(obj || {})); }

  function estadoDe(id) {
    if (Object.prototype.hasOwnProperty.call(fontes, id)) return fontes[id];
    if (Object.prototype.hasOwnProperty.call(calcPorId, id)) return resultados[id] || {status: 'loading', data: null};
    return {status: 'missing', data: []};
  }

  function calcular() {
    resultados = {};
    var emCurso = {};
    function avaliar(id) {
      if (Object.prototype.hasOwnProperty.call(fontes, id)) return fontes[id];
      var c = calcPorId[id];
      if (!c) return {status: 'missing', data: [], message: 'Fonte inexistente: ' + id};
      if (resultados[id]) return resultados[id];
      if (emCurso[id]) return {status: 'error', data: null, message: 'Cálculo circular: ' + id};
      emCurso[id] = true;
      var entradas = (c.inputs || []).map(avaliar);
      var ruim = null;
      for (var i = 0; i < entradas.length; i++) { if (entradas[i].status !== 'ok') { ruim = entradas[i]; break; } }
      var r;
      if (ruim) {
        r = {status: ruim.status === 'loading' ? 'loading' : 'error', data: null, message: ruim.message || ''};
      } else {
        try {
          r = {status: 'ok', data: c.fn.apply(null, entradas.map(function (e) { return e.data; }))};
        } catch (erro) {
          console.error('[painel] erro no cálculo "' + id + '":', erro);
          r = {status: 'error', data: null, message: String((erro && erro.message) || erro)};
        }
      }
      emCurso[id] = false;
      resultados[id] = r;
      return r;
    }
    calcs.forEach(function (c) { avaliar(c.id); });
  }

  function idsConhecidos() {
    return Object.keys(fontes).concat(calcs.map(function (c) { return c.id; }));
  }

  function desenhar(el) {
    var nome = el.getAttribute('data-draw');
    var impl = desenhos[nome];
    if (!impl) return;
    var anteriores = leituras;
    leituras = new Set((el.getAttribute('data-source') || '').split(/\s+/).filter(Boolean));
    try {
      if (typeof impl === 'function') {
        impl(el);
      } else {
        if (!estados.has(el)) estados.set(el, typeof impl.mount === 'function' ? impl.mount(el) : {});
        if (typeof impl.update === 'function') impl.update(el, estados.get(el));
      }
    } catch (erro) {
      console.error('[painel] erro ao desenhar "' + nome + '":', erro);
    }
    dependencias.set(el, leituras);
    leituras = anteriores;
    desenhados.add(el);
    larguras.set(el, el.clientWidth);
  }

  function avisarOuvintes() {
    ouvintes.slice().forEach(function (fn) {
      try { fn(); } catch (erro) { console.error('[painel] erro em onData:', erro); }
    });
  }

  function atualizar(tudo) {
    calcular();
    var mudou = {};
    idsConhecidos().forEach(function (id) {
      var d = estadoDe(id);
      var s = d.status + '|' + JSON.stringify(d.data);
      if (s !== assinaturas[id]) { mudou[id] = true; assinaturas[id] = s; }
    });
    var sp = JSON.stringify(parametros);
    if (sp !== assinaturas[PARAMS_ID]) { mudou[PARAMS_ID] = true; assinaturas[PARAMS_ID] = sp; }
    document.querySelectorAll('[data-draw]').forEach(function (el) {
      if (!desenhos[el.getAttribute('data-draw')]) return;
      var deps = dependencias.get(el);
      var afetado = !deps || Array.from(deps).some(function (id) { return mudou[id]; });
      if (tudo || !desenhados.has(el) || afetado) desenhar(el);
    });
    avisarOuvintes();
  }

  var dash = {
    calc: function (id, def) {
      var c = {id: id, inputs: (def && def.inputs) || [], fn: def && def.fn, title: def && def.title, description: def && def.description};
      if (calcPorId[id]) calcs = calcs.filter(function (x) { return x.id !== id; });
      calcs.push(c);
      calcPorId[id] = c;
      if (iniciado) atualizar(false);
    },
    data: function (id) {
      if (leituras) leituras.add(id);
      var d = estadoDe(id);
      return {
        status: d.status,
        data: d.data,
        message: d.message || '',
        refreshing: false,
        truncated: false,
        meta: null,
        columns: Array.isArray(d.data) && d.data.length && typeof d.data[0] === 'object' && d.data[0] !== null ? Object.keys(d.data[0]) : [],
      };
    },
    draw: function (nome, impl) {
      if (impl !== undefined) {
        desenhos[nome] = impl;
        if (!iniciado) return;
      }
      document.querySelectorAll('[data-draw]').forEach(function (el) {
        if (el.getAttribute('data-draw') === nome) desenhar(el);
      });
    },
    params: function () {
      if (leituras) leituras.add(PARAMS_ID);
      return copia(parametros);
    },
    setParams: function (novos) {
      Object.keys(novos || {}).forEach(function (k) { parametros[k] = novos[k]; });
      if (iniciado) atualizar(false);
    },
    resetParams: function () {
      parametros = copia(padroes);
      if (iniciado) atualizar(false);
    },
    onData: function (fn) {
      if (typeof fn !== 'function') return;
      ouvintes.push(fn);
      try { fn(); } catch (erro) { console.error('[painel] erro em onData:', erro); }
    },
  };
  window.dash = dash;

  // O painel grava pelo banco do Claude (db.doc(caminho).set/delete). Aqui cada
  // gravação vai para a função /api/dados com a senha de edição; se der certo,
  // o dado muda também na página e o painel recalcula, como no Claude.
  // Qualquer recusa faz o painel mostrar a própria mensagem de "não foi salvo".
  function porId(a, b) { return a.id < b.id ? -1 : a.id > b.id ? 1 : 0; }

  function lerSenha() {
    try { return localStorage.getItem(CHAVE_SENHA) || ''; } catch (e) { return ''; }
  }
  function guardarSenha(s) {
    try { if (s) localStorage.setItem(CHAVE_SENHA, s); else localStorage.removeItem(CHAVE_SENHA); } catch (e) { /* navegador sem armazenamento */ }
  }

  function aplicarLocal(fonte, acao, id, dados) {
    var atual = (fontes[fonte] && Array.isArray(fontes[fonte].data)) ? fontes[fonte].data : [];
    var resto = atual.filter(function (d) { return d.id !== id; });
    var nova = acao === 'delete' ? resto : resto.concat([Object.assign({}, dados, {id: id})]);
    nova.sort(porId);
    fontes[fonte] = {status: 'ok', data: nova};
    if (iniciado) atualizar(false);
  }

  function gravar(acao, caminho, dados) {
    var erro;
    if (!gravavel) {
      erro = new Error('Somente leitura: este endereço não tem a função de dados do Netlify.');
      erro.code = 'read-only';
      return Promise.reject(erro);
    }
    var corte = String(caminho).lastIndexOf('/');
    var fonte = COLECAO_FONTE[String(caminho).slice(0, corte)];
    var id = String(caminho).slice(corte + 1);
    if (!fonte || !id) return Promise.reject(new Error('Caminho desconhecido: ' + caminho));
    var senha = lerSenha() || window.prompt('Senha de edição do painel:') || '';
    if (!senha) {
      erro = new Error('Gravação cancelada: sem senha.');
      erro.code = 'read-only';
      return Promise.reject(erro);
    }
    return fetch(endereco(API_DADOS), {
      method: 'POST',
      cache: 'no-store',
      headers: {'content-type': 'application/json', 'x-senha': senha},
      body: JSON.stringify({acao: acao, caminho: caminho, dados: dados}),
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (corpo) {
        if (!r.ok) {
          if (r.status === 401 || r.status === 403) guardarSenha('');
          var falha = new Error(corpo.erro || ('Falha ao gravar (' + r.status + ')'));
          falha.code = r.status === 401 || r.status === 403 ? 'read-only' : 'transient';
          console.error('[painel] ' + falha.message);
          throw falha;
        }
        guardarSenha(senha);
        aplicarLocal(fonte, acao, id, dados);
      });
    });
  }

  var banco = {
    available: true,
    doc: function (caminho) {
      return {
        set: function (dados) { return gravar('set', caminho, dados); },
        delete: function () { return gravar('delete', caminho); },
      };
    },
  };
  window.claude = window.claude || {};
  window.claude.use = function (nome) {
    if (nome === 'db') return Promise.resolve(banco);
    return Promise.reject(new Error('Recurso do Claude indisponível neste site: ' + nome));
  };

  function endereco(caminho) { return new URL(caminho, document.baseURI).href; }
  function enderecoPainel(nome) { return new URL(nome, endereco(PASTA_PAINEL)).href; }

  function lerTexto(caminho) {
    return fetch(endereco(caminho), {cache: 'no-cache'}).then(function (r) {
      if (!r.ok) throw new Error(caminho + ': ' + r.status);
      return r.text();
    });
  }
  function lerJson(caminho) { return lerTexto(caminho).then(function (t) { return JSON.parse(t); }); }

  function carregarCss(href) {
    return new Promise(function (ok) {
      var link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      link.onload = ok;
      link.onerror = ok;
      document.head.appendChild(link);
    });
  }

  function executarScript(origem) {
    return new Promise(function (ok) {
      var s = document.createElement('script');
      if (origem.src) {
        s.src = origem.src;
        s.async = false;
        s.onload = ok;
        s.onerror = function () { console.error('[painel] não carregou ' + origem.src); ok(); };
        document.body.appendChild(s);
      } else {
        s.textContent = origem.texto;
        document.body.appendChild(s);
        ok();
      }
    });
  }

  function mostrarFalha(raiz) {
    var p = document.createElement('p');
    p.className = 'motor-falha';
    p.textContent = 'Não foi possível carregar o painel. Abra-o pelo endereço do site (Netlify): aberto direto do computador, o navegador bloqueia a leitura dos dados.';
    raiz.replaceChildren(p);
  }

  var ultimaLargura = 0;
  var esperaResize = null;
  function aoMudarLargura() {
    var raiz = document.getElementById('dash-root');
    var w = raiz ? raiz.clientWidth : window.innerWidth;
    if (w === ultimaLargura) return;
    ultimaLargura = w;
    document.querySelectorAll('[data-draw]').forEach(function (el) {
      if (!desenhados.has(el) || !el.querySelector('svg')) return;
      if (larguras.get(el) !== el.clientWidth) desenhar(el);
    });
    avisarOuvintes();
  }

  // Lê os números da função /api/dados; sem a função (erro 404 ou sem rede), lê os arquivos de /dados.
  function carregarDados() {
    var ids = Object.keys(FONTES);
    function arquivos() {
      return Promise.all(ids.map(function (id) { return lerJson(FONTES[id]); })).then(function (lista) {
        var dados = {};
        ids.forEach(function (id, i) { dados[id] = lista[i]; });
        return dados;
      });
    }
    return fetch(endereco(API_DADOS), {cache: 'no-store'}).then(function (r) {
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(API_DADOS + ': ' + r.status);
      return r.json().catch(function () { return null; });
    }, function () { return null; }).then(function (api) {
      if (api && Array.isArray(api.periodos) && Array.isArray(api.linhas)) {
        gravavel = true;
        return {periodos: api.periodos.slice().sort(porId), linhas_salvas: api.linhas.slice().sort(porId)};
      }
      return arquivos();
    });
  }

  function montar() {
    var raiz = document.getElementById('dash-root');
    var pedidos = [lerTexto(PASTA_PAINEL + 'index.html'), lerJson(ARQUIVO_PARAMS), carregarDados()];

    Promise.all(pedidos).then(function (r) {
      padroes = r[1] || {};
      parametros = copia(padroes);
      Object.keys(FONTES).forEach(function (id) { fontes[id] = {status: 'ok', data: r[2][id] || []}; });

      var modelo = document.createElement('template');
      modelo.innerHTML = r[0];
      var frag = modelo.content;

      var estilos = Array.prototype.map.call(frag.querySelectorAll('link[rel="stylesheet"][href]'), function (l) {
        var href = enderecoPainel(l.getAttribute('href'));
        l.remove();
        return href;
      });
      var scripts = Array.prototype.map.call(frag.querySelectorAll('script'), function (s) {
        var item = s.hasAttribute('src') ? {src: enderecoPainel(s.getAttribute('src'))} : {texto: s.textContent};
        s.remove();
        return item;
      });

      return Promise.all(estilos.map(carregarCss)).then(function () {
        raiz.replaceChildren(frag);
        return scripts.reduce(function (fila, item) {
          return fila.then(function () { return executarScript(item); });
        }, Promise.resolve());
      });
    }).then(function () {
      iniciado = true;
      atualizar(true);
      ultimaLargura = raiz.clientWidth;
      window.addEventListener('resize', function () {
        clearTimeout(esperaResize);
        esperaResize = setTimeout(aoMudarLargura, 120);
      });
    }).catch(function (erro) {
      console.error('[painel]', erro);
      mostrarFalha(raiz);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar);
  else montar();
})();
