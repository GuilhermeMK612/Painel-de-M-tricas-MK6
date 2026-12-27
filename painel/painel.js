(function () {
  const L = d3.formatLocale({decimal: ',', thousands: '.', grouping: [3], currency: ['R$ ', '']});
  const fInt = L.format(',d');
  const fBRL = L.format('$,.2f');
  const fPct = L.format('.2%');
  const fmt = (v, kind) => {
    if (v === null || v === undefined || v === '') return '—';
    if (kind === 'txt') return String(v);
    if (kind === 'date') { const s = String(v); return s.length >= 10 ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : s; }
    const x = Number(v);
    if (!Number.isFinite(x)) return '—';
    if (kind === 'int') return fInt(Math.round(x));
    if (kind === 'brl') return fBRL(x);
    if (kind === 'pct') return fPct(x);
    return String(v);
  };
  const enc = (s) => String(s).replace(/%/g, '%25').replace(/&/g, '%26').replace(/=/g, '%3D').replace(/,/g, '%2C');
  const encW = (s) => String(s).replace(/%/g, '%25').replace(/&/g, '%26').replace(/=/g, '%3D');
  const ok = (id) => { const d = dash.data(id); return d.status === 'ok' && Array.isArray(d.data) ? d.data : null; };
  const failText = (id) => (dash.data(id).status === 'error' ? 'Falha ao carregar' : '—');
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const markEl = (e, src, field, sel) => {
    e.setAttribute('data-source', src);
    e.setAttribute('data-field', field);
    if (typeof sel === 'number') e.setAttribute('data-row', String(sel)); else e.setAttribute('data-where', sel);
    return e;
  };
  if (window.mk6Funil === undefined) window.mk6Funil = '';
  const dd = (v) => fmt(v, 'date');
  window.mk6 = {fmt, enc, encW, ok, failText, mk, markEl, dd};

  // ===== ordenação das tabelas pelo clique no título da coluna =====
  window.mk6Ordem = window.mk6Ordem || {};
  const valorCelula = (td) => {
    const t = (td.textContent || '').trim();
    if (!t || t === '—' || t === 'n/i') return null;
    const limpo = t.replace(/R\$\s?/g, '').replace(/[▲▼*%\s]/g, '').replace(/\./g, '').replace(',', '.');
    const n = Number(limpo);
    return Number.isFinite(n) && /\d/.test(limpo) ? n : t.toLocaleLowerCase('pt-BR');
  };
  const ordenarTabela = (tb) => {
    const tabela = tb.closest('table');
    if (!tabela) return;
    const ths = [...tabela.querySelectorAll('thead th')];
    const est = window.mk6Ordem[tabela.id];
    ths.forEach((th, i) => {
      th.classList.toggle('x-ord', true);
      th.setAttribute('aria-sort', est && est.col === i ? (est.dir > 0 ? 'ascending' : 'descending') : 'none');
    });
    if (!est) return;
    const linhas = [...tb.rows];
    if (linhas.length < 2 || linhas.some((tr) => tr.cells.length <= est.col)) return;
    linhas.sort((a, b) => {
      const x = valorCelula(a.cells[est.col]);
      const y = valorCelula(b.cells[est.col]);
      if (x === null && y === null) return 0;
      if (x === null) return 1;
      if (y === null) return -1;
      if (typeof x === 'number' && typeof y === 'number') return (x - y) * est.dir;
      return String(x).localeCompare(String(y), 'pt-BR') * est.dir;
    });
    linhas.forEach((tr) => tb.appendChild(tr));
  };
  // valor único marcado (KPIs, frases, chips)
  dash.draw('val', (el) => {
    const src = el.getAttribute('data-source');
    const d = dash.data(src);
    if (d.status !== 'ok' || !Array.isArray(d.data)) {
      el.textContent = '—';
      if (d.status !== 'loading') el.classList.remove('dash-skeleton');
      return;
    }
    let row;
    const r = el.getAttribute('data-row');
    const w = el.getAttribute('data-where');
    if (r !== null) row = d.data[Number(r)];
    else if (w) {
      const pares = w.split('&').map((p) => p.split('=').map((x) => decodeURIComponent(x)));
      row = d.data.find((linha) => pares.every(([k, v]) => String(linha[k]) === v));
    }
    el.classList.remove('dash-skeleton');
    el.textContent = row ? fmt(row[el.getAttribute('data-field')], el.getAttribute('data-fmt')) : '—';
  });

  // 01 · modelo estrutural
  dash.draw('estrutura', (el) => {
    const tot = ok('totais');
    el.replaceChildren();
    if (!tot || !tot.length) { el.append(mk('p', 'x-empty', failText('totais'))); return; }
    const t = tot[0];
    const cx = ok('periodo_atual');
    const etapas = [
      {k: 'leads', nome: 'Leads', f: 'int', dica: 'Contatos que entraram no funil no período.'},
      {k: 'agendamentos', nome: 'Agendamentos', f: 'int', dica: 'Reuniões marcadas pelos pré-vendas.'},
      {k: 'comparecimentos', nome: 'Comparecimentos', f: 'int', dica: 'Reuniões que aconteceram (show-up).'},
      {k: 'pitchs', nome: 'Pitchs', f: 'int', dica: 'Reuniões em que a oferta foi apresentada.'},
      {k: 'vendas', nome: 'Vendas', f: 'int', dica: 'Contratos fechados.'},
      {k: 'faturamento', nome: 'Faturamento', f: 'brl', dica: 'Valor das vendas fechadas. Abaixo, o caixa coletado no período.'},
    ];
    const passos = [
      {k: 'tx_agend', f1: 'agend.', f2: '÷ leads'},
      {k: 'tx_comparec', f1: 'comparec.', f2: '÷ agend.'},
      {k: 'tx_pitch', f1: 'pitchs', f2: '÷ comparec.'},
      {k: 'tx_fech', f1: 'vendas', f2: '÷ pitchs'},
      {k: 'ticket', f1: 'ticket', f2: 'médio', fmt: 'brl'},
    ];
    const W = Math.max(280, el.clientWidth);
    const horiz = W >= 860;
    const svg = d3.select(el).append('svg').attr('width', '100%').attr('role', 'img')
      .attr('aria-label', 'Modelo estrutural do funil: leads, agendamentos, comparecimentos, pitchs, vendas e faturamento, com a taxa de passagem entre as etapas');
    svg.append('defs').append('marker').attr('id', 'mk6-seta').attr('viewBox', '0 0 10 10').attr('refX', 9).attr('refY', 5)
      .attr('markerWidth', 6).attr('markerHeight', 6).attr('orient', 'auto-start-reverse')
      .append('path').attr('d', 'M0 0L10 5L0 10z').attr('class', 'x-arw');
    const tip = mk('div', 'x-tip');
    tip.hidden = true;
    el.append(tip);
    const showTip = (event, titulo, texto) => {
      tip.replaceChildren(mk('strong', '', titulo), mk('div', '', texto));
      tip.hidden = false;
      const box = el.getBoundingClientRect();
      let x = event.clientX - box.left + 14;
      const y = event.clientY - box.top + 14;
      if (x + 240 > box.width) x = Math.max(0, box.width - 250);
      tip.style.left = `${x}px`;
      tip.style.top = `${y}px`;
    };
    const fitText = (sel, max, start, min) => {
      let fs = start;
      sel.style('font-size', `${fs}px`);
      while (sel.node().getComputedTextLength() > max && fs > min) { fs -= 1; sel.style('font-size', `${fs}px`); }
    };
    if (horiz) {
      const gaps = [70, 70, 70, 70, 104];
      const pesos = [1, 1, 1.2, 1, 1, 1.6];
      const livre = W - d3.sum(gaps);
      const soma = d3.sum(pesos);
      let x = 0;
      const nos = etapas.map((e, i) => { const w = (livre * pesos[i]) / soma; const n = {...e, x, w}; x += w + (gaps[i] || 0); return n; });
      const y0 = 10;
      const h = 124;
      svg.attr('viewBox', `0 0 ${W} ${y0 + h + 12}`);
      nos.forEach((n) => {
        const g = svg.append('g').attr('class', n.k === 'faturamento' ? 'x-node x-node-hl' : 'x-node');
        g.append('rect').attr('x', n.x + 0.5).attr('y', y0).attr('width', n.w - 1).attr('height', h).attr('rx', 10).attr('class', 'x-node-box');
        g.append('text').attr('x', n.x + 12).attr('y', y0 + 24).attr('class', 'x-node-k').text(n.nome.toUpperCase());
        const v = markEl(g.append('text').attr('x', n.x + 12).attr('y', y0 + 62).attr('class', 'x-node-v').text(fmt(t[n.k], n.f)).node(), 'totais', n.k, 0);
        fitText(d3.select(v), n.w - 24, 28, 12);
        if (n.k === 'faturamento') {
          g.append('text').attr('x', n.x + 12).attr('y', y0 + h - 34).attr('class', 'x-node-sub').text('CAIXA COLETADO');
          const c = g.append('text').attr('x', n.x + 12).attr('y', y0 + h - 16).attr('class', 'x-node-sub2').text(cx && cx.length ? fmt(cx[0].caixa_coletado, 'brl') : '—');
          if (cx && cx.length) markEl(c.node(), 'periodo_atual', 'caixa_coletado', 0);
        } else {
          const tw = n.w - 24;
          const share = t.leads ? t[n.k] / t.leads : 0;
          g.append('rect').attr('x', n.x + 12).attr('y', y0 + h - 26).attr('width', tw).attr('height', 5).attr('rx', 2.5).attr('class', 'x-track');
          g.append('rect').attr('x', n.x + 12).attr('y', y0 + h - 26).attr('width', Math.max(2, tw * share)).attr('height', 5).attr('rx', 2.5).attr('class', 'x-fill');
        }
        g.append('rect').attr('x', n.x).attr('y', y0).attr('width', n.w).attr('height', h).attr('fill', 'transparent')
          .on('mousemove', (event) => showTip(event, n.nome, n.dica)).on('mouseleave', () => { tip.hidden = true; });
      });
      passos.forEach((p, i) => {
        const a = nos[i];
        const b = nos[i + 1];
        const xA = a.x + a.w;
        const xB = b.x;
        const xm = (xA + xB) / 2;
        const ym = y0 + h / 2;
        svg.append('line').attr('x1', xA + 4).attr('x2', xB - 4).attr('y1', ym).attr('y2', ym).attr('class', 'x-link').attr('marker-end', 'url(#mk6-seta)');
        const r = svg.append('text').attr('x', xm).attr('y', ym - 10).attr('text-anchor', 'middle').attr('class', 'x-rate').text(fmt(t[p.k], p.fmt || 'pct'));
        markEl(r.node(), 'totais', p.k, 0);
        fitText(r, xB - xA - 6, 13, 9);
        const f = svg.append('text').attr('x', xm).attr('y', ym + 20).attr('text-anchor', 'middle').attr('class', 'x-formula');
        f.append('tspan').attr('x', xm).text(p.f1);
        f.append('tspan').attr('x', xm).attr('dy', 12).text(p.f2);
      });
    } else {
      const nh = 74;
      const lh = 56;
      const H = etapas.length * nh + (etapas.length - 1) * lh + 4;
      svg.attr('viewBox', `0 0 ${W} ${H}`);
      etapas.forEach((e, i) => {
        const y = i * (nh + lh) + 1;
        const g = svg.append('g').attr('class', e.k === 'faturamento' ? 'x-node x-node-hl' : 'x-node');
        g.append('rect').attr('x', 0.5).attr('y', y).attr('width', W - 1).attr('height', nh).attr('rx', 10).attr('class', 'x-node-box');
        g.append('text').attr('x', 14).attr('y', y + 24).attr('class', 'x-node-k').text(e.nome.toUpperCase());
        const v = g.append('text').attr('x', 14).attr('y', y + 56).attr('class', 'x-node-v').text(fmt(t[e.k], e.f));
        markEl(v.node(), 'totais', e.k, 0);
        fitText(v, W * 0.55, 24, 12);
        if (e.k === 'faturamento') {
          g.append('text').attr('x', W - 14).attr('y', y + 32).attr('text-anchor', 'end').attr('class', 'x-node-sub').text('CAIXA COLETADO');
          const c = g.append('text').attr('x', W - 14).attr('y', y + 52).attr('text-anchor', 'end').attr('class', 'x-node-sub2').text(cx && cx.length ? fmt(cx[0].caixa_coletado, 'brl') : '—');
          if (cx && cx.length) markEl(c.node(), 'periodo_atual', 'caixa_coletado', 0);
        } else {
          const x0 = W * 0.6;
          const tw = W - 14 - x0;
          const share = t.leads ? t[e.k] / t.leads : 0;
          g.append('rect').attr('x', x0).attr('y', y + nh / 2 - 2.5).attr('width', tw).attr('height', 5).attr('rx', 2.5).attr('class', 'x-track');
          g.append('rect').attr('x', x0).attr('y', y + nh / 2 - 2.5).attr('width', Math.max(2, tw * share)).attr('height', 5).attr('rx', 2.5).attr('class', 'x-fill');
        }
        if (i < passos.length) {
          const p = passos[i];
          const yA = y + nh;
          const yB = yA + lh;
          svg.append('line').attr('x1', 30).attr('x2', 30).attr('y1', yA + 4).attr('y2', yB - 4).attr('class', 'x-link').attr('marker-end', 'url(#mk6-seta)');
          const r = svg.append('text').attr('x', 46).attr('y', (yA + yB) / 2 + 5).attr('class', 'x-rate').text(fmt(t[p.k], p.fmt || 'pct'));
          markEl(r.node(), 'totais', p.k, 0);
          const rw = r.node().getComputedTextLength();
          svg.append('text').attr('x', 46 + rw + 10).attr('y', (yA + yB) / 2 + 5).attr('class', 'x-formula').text(`${p.f1} ${p.f2}`);
        }
      });
    }
  });

  // 02 · tabela por canal
  const COLS_CANAL = [['canal', 'txt'], ['leads', 'int'], ['agendamentos', 'int'], ['comparecimentos', 'int'], ['pitchs', 'int'], ['vendas', 'int'], ['faturamento', 'brl'], ['tx_agend', 'pct'], ['tx_comparec', 'pct'], ['tx_pitch', 'pct'], ['tx_fech', 'pct'], ['tx_conv', 'pct'], ['fat_por_lead', 'brl']];
  const HEAT = ['tx_agend', 'tx_comparec', 'tx_pitch', 'tx_fech', 'tx_conv', 'fat_por_lead'];
  dash.draw('canais-corpo', (tb) => {
    const rows = ok('por_canal');
    tb.replaceChildren();
    if (!rows) { const tr = tb.insertRow(); const td = tr.insertCell(); td.colSpan = COLS_CANAL.length; td.className = 'x-empty'; td.textContent = failText('por_canal'); return; }
    const max = {};
    HEAT.forEach((k) => { max[k] = d3.max(rows, (r) => (r[k] === null ? 0 : r[k])) || 1; });
    const maxLeads = d3.max(rows, (r) => r.leads) || 1;
    rows.forEach((r) => {
      const tr = tb.insertRow();
      tr.setAttribute('data-key', enc(r.canal));
      COLS_CANAL.forEach(([k, f]) => {
        const td = tr.insertCell();
        td.textContent = fmt(r[k], f);
        if (HEAT.includes(k) && r[k] !== null) {
          const a = 0.06 + 0.42 * Math.min(1, r[k] / max[k]);
          td.style.backgroundColor = `rgba(232, 21, 46, ${a.toFixed(3)})`;
          if (r[k] === max[k]) td.style.color = '#FFFFFF';
        }
        if (k === 'leads') td.style.backgroundImage = `linear-gradient(90deg, rgba(255, 255, 255, .16) ${((r.leads / maxLeads) * 100).toFixed(1)}%, transparent 0)`;
      });
    });
    ordenarTabela(tb);
  });
  dash.draw('canais-total', (tf) => {
    const tot = ok('totais');
    tf.replaceChildren();
    if (!tot || !tot.length) return;
    const tr = tf.insertRow();
    COLS_CANAL.forEach(([k, f]) => {
      const td = tr.insertCell();
      if (k === 'canal') { td.textContent = 'Total'; return; }
      td.textContent = fmt(tot[0][k], f);
      markEl(td, 'totais', k, 0);
    });
  });

  // 03 · abas de funil + tabela por pré-vendas
  const redesenhar = () => { dash.draw('abas'); dash.draw('referencia'); dash.draw('pre-vendas-corpo'); };
  dash.draw('abas', (box) => {
    const rows = ok('funil_por_canal');
    const canais = rows ? rows.map((r) => r.canal) : [];
    if (window.mk6Funil && !canais.includes(window.mk6Funil)) window.mk6Funil = '';
    const atual = window.mk6Funil;
    box.replaceChildren(...[''].concat(canais).map((c) => {
      const b = mk('button', c === atual ? 'x-tab is-on' : 'x-tab', c || 'Todos os canais');
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(c === atual));
      b.addEventListener('click', () => { window.mk6Funil = c; redesenhar(); });
      return b;
    }));
  });
  const TAXAS_REF = [['tx_agend', 'Tx. Agend.'], ['tx_comparec', 'Tx. Comparec.'], ['tx_pitch', 'Tx. Pitch'], ['tx_conv', 'Tx. Conversão']];
  dash.draw('referencia', (p) => {
    const canal = window.mk6Funil;
    const src = canal ? 'funil_por_canal' : 'funil_totais';
    const rows = ok(src);
    p.replaceChildren();
    if (!rows) { p.textContent = failText(src); return; }
    const ref = canal ? rows.find((r) => r.canal === canal) : rows[0];
    if (!ref) { p.textContent = '—'; return; }
    p.append(mk('span', 'x-ref-k', canal ? `Média do funil ${canal}` : 'Média da operação'));
    TAXAS_REF.forEach(([k, nome], i) => {
      if (i) p.append(document.createTextNode('  ·  '));
      p.append(document.createTextNode(`${nome} `));
      const b = mk('b', '', fmt(ref[k], 'pct'));
      markEl(b, src, k, canal ? `canal=${encW(canal)}` : 0);
      p.append(b);
    });
  });
  const COLS_SDR = [['pre_vendas', 'txt'], ['origem', 'txt'], ['leads', 'int'], ['agendamentos', 'int'], ['comparecimentos', 'int'], ['pitchs', 'int'], ['vendas', 'int'], ['faturamento', 'brl'], ['tx_agend', 'pct'], ['tx_comparec', 'pct'], ['tx_pitch', 'pct'], ['tx_conv', 'pct'], ['part_fat_canal', 'pct'], ['part_fat_total', 'pct']];
  const COMPARA = ['tx_agend', 'tx_comparec', 'tx_pitch', 'tx_conv'];
  dash.draw('pre-vendas-corpo', (tb) => {
    const linhas = ok('funil_linhas');
    const canal = window.mk6Funil;
    const refRows = ok(canal ? 'funil_por_canal' : 'funil_totais');
    tb.replaceChildren();
    if (!linhas) { const tr = tb.insertRow(); const td = tr.insertCell(); td.colSpan = COLS_SDR.length; td.className = 'x-empty'; td.textContent = failText('funil_linhas'); return; }
    const ref = refRows ? (canal ? refRows.find((r) => r.canal === canal) : refRows[0]) : null;
    const nulo = (v) => (v === null ? -1 : v);
    const vis = linhas.filter((r) => !canal || r.canal === canal)
      .sort((a, b) => nulo(b.tx_conv) - nulo(a.tx_conv) || b.faturamento - a.faturamento || b.comparecimentos - a.comparecimentos || b.leads - a.leads);
    vis.forEach((r) => {
      const tr = tb.insertRow();
      tr.setAttribute('data-key', `${enc(r.pre_vendas)},${enc(r.origem)}`);
      COLS_SDR.forEach(([k, f]) => {
        const td = tr.insertCell();
        if (k === 'pitchs' && r.pitch_informado === 'nao') { td.textContent = 'n/i'; return; }
        td.textContent = fmt(r[k], f);
        if (f === 'pct' && r[k] !== null && r[k] > 1) { td.classList.add('x-flag'); return; }
        if (COMPARA.includes(k) && ref && r[k] !== null && ref[k] !== null && Math.abs(r[k] - ref[k]) > 1e-9) td.classList.add(r[k] > ref[k] ? 'x-up' : 'x-down');
      });
    });
    ordenarTabela(tb);
  });

  // 04 · ranking
  // 04 · visão geral por pré-vendas (todos os canais somados)
  const COLS_GERAL = [['pre_vendas', 'txt'], ['leads', 'int'], ['agendamentos', 'int'], ['comparecimentos', 'int'], ['pitchs', 'int'], ['vendas', 'int'], ['faturamento', 'brl'], ['tx_agend', 'pct'], ['tx_comparec', 'pct'], ['tx_pitch', 'pct'], ['tx_conv', 'pct'], ['no_shows', 'int'], ['tx_noshow', 'pct'], ['reagendamentos', 'int'], ['desmarcadas', 'int']];
  const COLS_DIARIO = ['no_shows', 'tx_noshow', 'reagendamentos', 'desmarcadas'];
  dash.draw('geral-sdr-corpo', (tb) => {
    const rows0 = ok('geral_sdr');
    const tot = ok('geral_totais');
    tb.replaceChildren();
    if (!rows0) { const tr = tb.insertRow(); const td = tr.insertCell(); td.colSpan = COLS_GERAL.length; td.className = 'x-empty'; td.textContent = failText('geral_sdr'); return; }
    const ref = tot && tot.length ? tot[0] : null;
    const rows = rows0.slice().sort((a, b) => b.faturamento - a.faturamento || b.vendas - a.vendas || b.leads - a.leads);
    const maxLeads = d3.max(rows, (r) => r.leads) || 1;
    const diarioSdr = ok('geral_diario_sdr') || [];
    rows.forEach((r) => {
      const tr = tb.insertRow();
      tr.setAttribute('data-key', enc(r.pre_vendas));
      const dia = diarioSdr.find((x) => x.pre_vendas === r.pre_vendas);
      COLS_GERAL.forEach(([k, f]) => {
        const td = tr.insertCell();
        if (COLS_DIARIO.includes(k)) { td.textContent = dia ? fmt(dia[k], f) : '—'; return; }
        td.textContent = fmt(r[k], f);
        if (k === 'leads') td.style.backgroundImage = `linear-gradient(90deg, rgba(255, 255, 255, .16) ${((r.leads / maxLeads) * 100).toFixed(1)}%, transparent 0)`;
        if (f === 'pct' && r[k] !== null && r[k] > 1) { td.classList.add('x-flag'); return; }
        if (COMPARA.includes(k) && ref && r[k] !== null && ref[k] !== null && Math.abs(r[k] - ref[k]) > 1e-9) td.classList.add(r[k] > ref[k] ? 'x-up' : 'x-down');
      });
    });
    ordenarTabela(tb);
  });
  dash.draw('geral-sdr-total', (tf) => {
    const tot = ok('geral_totais');
    const rows = ok('geral_sdr');
    tf.replaceChildren();
    if (!tot || !tot.length || !rows || !rows.length) return;
    const tr = tf.insertRow();
    const diarioSdr = ok('geral_diario_sdr') || [];
    const somaD = (k) => diarioSdr.reduce((acc, x) => acc + (Number(x[k]) || 0), 0);
    COLS_GERAL.forEach(([k, f]) => {
      const td = tr.insertCell();
      if (k === 'pre_vendas') { td.textContent = 'Total'; return; }
      if (COLS_DIARIO.includes(k)) {
        if (!diarioSdr.length) { td.textContent = '—'; return; }
        if (k === 'tx_noshow') { const ns = somaD('no_shows'); const cp = somaD('comparecimentos'); td.textContent = fmt(ns + cp ? ns / (ns + cp) : null, 'pct'); return; }
        td.textContent = fmt(somaD(k), f);
        return;
      }
      td.textContent = fmt(tot[0][k], f);
      markEl(td, 'geral_totais', k, 0);
    });
  });
  const geralMsg = (id, show) => { document.querySelectorAll(`#${id}`).forEach((p) => { p.hidden = !show; }); };
  dash.draw('geral-periodos-lista', (el) => {
    const rows = ok('geral_periodos');
    if (!rows) {
      el.textContent = failText('geral_periodos');
      ['geral-nota-topo', 'geral-vazio', 'geral-aviso-fora', 'geral-aviso-contido', 'geral-aviso-sobreposto'].forEach((id) => geralMsg(id, false));
      return;
    }
    const filtro = rows.some((r) => r.modo === 'filtro');
    const usados = rows.filter((r) => r.situacao === 'usado');
    el.textContent = usados.length ? usados.map((r) => `${dd(r.periodo_inicio)} → ${dd(r.periodo_fim)}`).join('  +  ') : '—';
    geralMsg('geral-nota-topo', !filtro && usados.length > 0);
    geralMsg('geral-vazio', filtro && !usados.length);
    geralMsg('geral-aviso-fora', filtro && rows.some((r) => r.situacao === 'fora_parcial'));
    geralMsg('geral-aviso-contido', filtro && rows.some((r) => r.situacao === 'contido'));
    geralMsg('geral-aviso-sobreposto', usados.some((r) => r.sobreposto));
  });

  // filtro de período da visão geral: os campos ficam fora de drawings e só ajustam value/hidden
  const dataInteira = (el) => !!(el && el.value && el.validity.valid);
  const geralMostrar = () => {
    const prm = dash.params() || {};
    [['geral-inicio', 'geral_inicio'], ['geral-fim', 'geral_fim']].forEach(([id, k]) => {
      document.querySelectorAll(`#${id}`).forEach((el) => { if (document.activeElement !== el) el.value = prm[k] || ''; });
    });
  };
  const geralAplicar = () => {
    const a = document.querySelector('#geral-inicio');
    const b = document.querySelector('#geral-fim');
    if (!a || !b) return;
    if (!a.value && !b.value) { geralMsg('geral-erro-datas', false); dash.setParams({geral_inicio: '', geral_fim: ''}); return; }
    if (!dataInteira(a) || !dataInteira(b)) return;
    if (a.value > b.value) { geralMsg('geral-erro-datas', true); return; }
    geralMsg('geral-erro-datas', false);
    dash.setParams({geral_inicio: a.value, geral_fim: b.value});
  };
  document.querySelectorAll('#geral-inicio, #geral-fim').forEach((el) => {
    el.addEventListener('change', geralAplicar);
    el.addEventListener('blur', () => {
      if (dataInteira(el)) return;
      const prm = dash.params() || {};
      const v = el.id === 'geral-inicio' ? prm.geral_inicio : prm.geral_fim;
      if (v) el.value = v;
    });
  });
  document.querySelectorAll('#geral-limpar').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#geral-inicio, #geral-fim').forEach((el) => { el.value = ''; });
      geralMsg('geral-erro-datas', false);
      dash.setParams({geral_inicio: '', geral_fim: ''});
    });
  });
  dash.onData(geralMostrar);

  // botões de mês no início: os 12 botões ficam no HTML; o script só liga/desliga, marca o mês aberto e escuta o clique
  let anoMeses = null;
  const alvoMes = {};
  const pad2 = (n) => String(n).padStart(2, '0');
  const ultimoDia = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const anoDoTopo = () => { const a = ok('periodo_atual'); return a && a.length ? Number(String(a[0].periodo_fim).slice(0, 4)) : null; };
  dash.draw('meses-ano', (sel) => {
    const hist = ok('historico') || [];
    const anos = [...new Set(hist.flatMap((p) => [Number(String(p.periodo_inicio).slice(0, 4)), Number(String(p.periodo_fim).slice(0, 4))]))].sort((a, b) => b - a);
    const ano = anoMeses || anoDoTopo() || anos[0] || new Date().getFullYear();
    sel.replaceChildren(...(anos.length ? anos : [ano]).map((y) => new Option(String(y), String(y))));
    sel.value = String(ano);
    sel.onchange = () => { anoMeses = Number(sel.value); dash.draw('meses-estado'); };
  });
  dash.draw('meses-estado', () => {
    const hist = ok('historico') || [];
    const atual = ok('periodo_atual');
    const selId = atual && atual.length ? atual[0].periodo : '';
    const ano = anoMeses || anoDoTopo() || new Date().getFullYear();
    document.querySelectorAll('#meses-salvos [data-mes]').forEach((b) => {
      const m = Number(b.getAttribute('data-mes'));
      const ini = `${ano}-${pad2(m)}-01`;
      const fim = `${ano}-${pad2(m)}-${pad2(ultimoDia(ano, m))}`;
      const cobre = hist.filter((p) => p.periodo_inicio <= fim && p.periodo_fim >= ini);
      const exato = cobre.find((p) => p.periodo_inicio === ini && p.periodo_fim === fim);
      const alvo = exato || cobre.slice().sort((x, y) => y.periodo_fim.localeCompare(x.periodo_fim))[0];
      const vazioId = `${ini}_${fim}`;
      alvoMes[m] = alvo ? alvo.periodo : vazioId;
      b.disabled = false;
      b.classList.toggle('x-vazio', !alvo);
      b.setAttribute('aria-selected', String(selId === vazioId || cobre.some((p) => p.periodo === selId)));
    });
  });
  document.querySelectorAll('#meses-salvos [data-mes]').forEach((b) => {
    b.addEventListener('click', () => {
      const id = alvoMes[Number(b.getAttribute('data-mes'))];
      if (id) { anoMeses = null; dash.setParams({periodo: id}); }
    });
  });

  // 05 · ranking de SDRs em cartões (pitchs e recebimento), no período escolhido
  const rkEl = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
  const rkIni = (nome) => String(nome).split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || '?';
  dash.draw('ranking-sdr', (el) => {
    const rows = ok('ranking_sdr');
    el.replaceChildren();
    if (!rows) { el.textContent = failText('ranking_sdr'); return; }
    const met = el.getAttribute('data-metric') === 'pitchs' ? 'pitchs' : 'faturamento';
    if (met === 'pitchs' && rows.length && rows.every((r) => r.pitchs === null)) { el.append(rkEl('p', 'x-rk-msg', 'Pitch não medido neste período.')); return; }
    const f = met === 'pitchs' ? 'int' : 'brl';
    const un = (v) => (met === 'pitchs' ? (v === 1 ? 'pitch' : 'pitchs') : '');
    const ord = rows.slice().sort((a, b) => b[met] - a[met] || b.faturamento - a.faturamento || b.pitchs - a.pitchs || a.pre_vendas.localeCompare(b.pre_vendas));
    const pont = ord.filter((r) => r[met] > 0);
    const zero = ord.filter((r) => !(r[met] > 0));
    const marcar = (s, r) => { s.setAttribute('data-source', 'ranking_sdr'); s.setAttribute('data-field', met); s.setAttribute('data-where', `pre_vendas=${enc(r.pre_vendas)}`); return s; };
    const valor = (r, cls) => {
      const w = rkEl('span', cls);
      w.append(marcar(rkEl('span', '', fmt(r[met], f)), r));
      if (un(r[met])) w.append(rkEl('small', '', un(r[met])));
      return w;
    };
    const dif = (a, b) => `${fmt(a[met] - b[met], f)}${un(a[met] - b[met]) ? ` ${un(a[met] - b[met])}` : ''}`;

    const lider = pont[0];
    const coroa = rkEl('div', lider ? 'x-rk-crown' : 'x-rk-crown x-rk-vaga');
    const avw = rkEl('div', 'x-rk-crown-av');
    const svg = d3.create('svg').attr('viewBox', '0 0 34 22').attr('aria-hidden', 'true');
    svg.append('path').attr('d', 'M3 20 L5 6 L12 12 L17 3 L22 12 L29 6 L31 20 Z');
    avw.append(svg.node(), rkEl('div', 'x-rk-av x-rk-av-lg', lider ? rkIni(lider.pre_vendas) : '?'));
    const txt = rkEl('div', 'x-rk-crown-t');
    if (lider) {
      txt.append(rkEl('div', 'x-rk-k', met === 'pitchs' ? 'Líder em pitchs' : 'Líder em recebimento'));
      txt.append(rkEl('div', 'x-rk-nome', lider.pre_vendas));
      const det = rkEl('div', 'x-rk-det');
      det.append(valor(lider, 'x-rk-v'));
      if (pont[1]) det.append(rkEl('span', '', ` · ${dif(lider, pont[1])} à frente de ${pont[1].pre_vendas}`));
      txt.append(det);
    } else {
      txt.append(rkEl('div', 'x-rk-k', 'Coroa vaga'));
      txt.append(rkEl('div', 'x-rk-nome', 'Ninguém pontuou ainda'));
      txt.append(rkEl('div', 'x-rk-det', met === 'pitchs' ? 'O primeiro pitch do período leva a coroa.' : 'O primeiro fechamento do período leva a coroa.'));
    }
    coroa.append(avw, txt);
    el.append(coroa);

    let recado;
    if (!lider) recado = 'Placar zerado para todo mundo. Quem sai na frente?';
    else if (!pont[1]) recado = `${lider.pre_vendas} abriu o placar. Quem vem atrás?`;
    else recado = `${pont[1].pre_vendas} está a ${dif(lider, pont[1])} da coroa.`;
    if (lider && zero.length) recado += ` ${zero.length} ainda sem pontuar.`;
    el.append(rkEl('p', 'x-rk-msg', recado));

    const lista = (titulo, arr, comPos) => {
      if (!arr.length) return;
      el.append(rkEl('div', 'x-rk-sec', titulo));
      const ol = rkEl('ol', 'x-rk-lista');
      arr.forEach((r, i) => {
        const li = rkEl('li', comPos ? (i < 3 ? 'x-rk-top' : '') : 'x-rk-zero');
        li.append(rkEl('span', 'x-rk-pos', comPos ? `${i + 1}º` : '–'), rkEl('span', 'x-rk-av', rkIni(r.pre_vendas)), rkEl('span', 'x-rk-n', r.pre_vendas), valor(r, 'x-rk-v'));
        ol.append(li);
      });
      el.append(ol);
    };
    lista('Ranking', pont, true);
    lista('Ainda sem pontuar', zero, false);
  });

  dash.draw('ranking', (el) => {
    const metric = el.getAttribute('data-metric');
    const kind = el.getAttribute('data-fmt');
    const rows0 = ok('por_sdr');
    el.replaceChildren();
    if (!rows0) { el.append(mk('p', 'x-empty', failText('por_sdr'))); return; }
    const nulo = (v) => (v === null ? -1 : v);
    const rows = rows0.slice().sort((a, b) => nulo(b[metric]) - nulo(a[metric]) || b.faturamento - a.faturamento);
    const W = Math.max(260, el.clientWidth);
    const rowH = 38;
    const H = rows.length * rowH + 8;
    const nameW = Math.min(118, Math.round(W * 0.3));
    const valW = kind === 'brl' ? 108 : 66;
    const x0 = nameW + 8;
    const x1 = W - valW - 6;
    const max = d3.max(rows, (r) => r[metric] || 0) || 1;
    const svg = d3.select(el).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', el.getAttribute('data-label'));
    const gid = `mk6-grad-${metric}`;
    const grad = svg.append('defs').append('linearGradient').attr('id', gid).attr('x1', '0').attr('x2', '1');
    const cores = metric === 'faturamento' ? ['#6E0A17', '#FF2B45'] : ['#4A4A4A', '#FFFFFF'];
    grad.append('stop').attr('offset', '0%').attr('stop-color', cores[0]);
    grad.append('stop').attr('offset', '100%').attr('stop-color', cores[1]);
    const tip = mk('div', 'x-tip');
    tip.hidden = true;
    el.append(tip);
    rows.forEach((r, i) => {
      const y = 4 + i * rowH;
      const g = svg.append('g');
      g.append('text').attr('x', 0).attr('y', y + rowH / 2 + 4).attr('class', 'x-bar-name').text(r.pre_vendas);
      g.append('rect').attr('x', x0).attr('y', y + 10).attr('width', Math.max(0, x1 - x0)).attr('height', rowH - 20).attr('rx', 4).attr('class', 'x-bar-track');
      const v = r[metric] || 0;
      g.append('rect').attr('x', x0).attr('y', y + 10).attr('width', v > 0 ? Math.max(3, ((x1 - x0) * v) / max) : 0).attr('height', rowH - 20).attr('rx', 4)
        .attr('fill', `url(#${gid})`).attr('class', i === 0 ? 'x-bar-top' : '');
      const t = g.append('text').attr('x', W).attr('y', y + rowH / 2 + 4).attr('text-anchor', 'end').attr('class', 'x-bar-val').text(fmt(r[metric], kind));
      markEl(t.node(), 'por_sdr', metric, `pre_vendas=${encW(r.pre_vendas)}`);
      g.append('rect').attr('x', 0).attr('y', y).attr('width', W).attr('height', rowH).attr('fill', 'transparent')
        .on('mousemove', (event) => {
          const linhas = [
            `Canais: ${r.canais}`,
            `Leads ${fmt(r.leads, 'int')} · Agend. ${fmt(r.agendamentos, 'int')} · Comparec. ${fmt(r.comparecimentos, 'int')}`,
            `Pitchs ${fmt(r.pitchs, 'int')} · Vendas ${fmt(r.vendas, 'int')}`,
            `Faturamento ${fmt(r.faturamento, 'brl')}`,
            `Tx. Agend. ${fmt(r.tx_agend, 'pct')} · Conversão ${fmt(r.tx_conv, 'pct')}`,
          ];
          tip.replaceChildren(mk('strong', '', r.pre_vendas), ...linhas.map((l) => mk('div', '', l)));
          tip.hidden = false;
          const box = el.getBoundingClientRect();
          let x = event.clientX - box.left + 14;
          if (x + 250 > box.width) x = Math.max(0, event.clientX - box.left - 260);
          tip.style.left = `${x}px`;
          tip.style.top = `${event.clientY - box.top + 14}px`;
        })
        .on('mouseleave', () => { tip.hidden = true; });
    });
  });

  // 06 · alertas automáticos
  dash.draw('alertas', (ul) => {
    const tot = ok('totais');
    const pc = ok('por_canal');
    const ps = ok('por_sdr');
    const li = ok('linhas');
    ul.replaceChildren();
    if (!tot || !pc || !ps || !li) { const item = mk('li', 'x-alert t-info'); item.append(mk('span', 'x-tag', 'Status'), mk('p', '', failText('linhas'))); ul.append(item); return; }
    const t = tot[0];
    const add = (tag, tom, partes) => {
      const item = mk('li', `x-alert t-${tom}`);
      const p = mk('p');
      partes.forEach((x) => p.append(typeof x === 'string' ? document.createTextNode(x) : x));
      item.append(mk('span', 'x-tag', tag), p);
      ul.append(item);
    };
    const b = (src, row, field, kind, sel) => markEl(mk('b', '', fmt(row[field], kind)), src, field, sel);
    const wCanal = (r) => `canal=${encW(r.canal)}`;
    const wSdr = (r) => `pre_vendas=${encW(r.pre_vendas)}`;
    const wLinha = (r) => `pre_vendas=${encW(r.pre_vendas)}&origem=${encW(r.origem)}`;

    const comAgenda = pc.filter((r) => r.agendamentos > 0 && r.tx_comparec !== null);
    if (comAgenda.length > 1) {
      const pior = comAgenda.reduce((a, r) => (r.tx_comparec < a.tx_comparec ? r : a));
      add('Gargalo', 'bad', [`${pior.canal} tem o menor comparecimento: `, b('por_canal', pior, 'tx_comparec', 'pct', wCanal(pior)), ' (', b('por_canal', pior, 'faltas', 'int', wCanal(pior)), ' faltas em ', b('por_canal', pior, 'agendamentos', 'int', wCanal(pior)), ' agendamentos).']);
    }
    if (t.sem_pitch > 0) {
      const top = ps.reduce((a, r) => (r.sem_pitch > a.sem_pitch ? r : a));
      add('Pitch', 'warn', [b('totais', t, 'sem_pitch', 'int', 0), ' das ', b('totais', t, 'comparecimentos', 'int', 0), ' reuniões realizadas terminaram sem pitch. Quem mais concentra: ', `${top.pre_vendas} (`, b('por_sdr', top, 'sem_pitch', 'int', wSdr(top)), ').']);
    }
    const comFat = pc.filter((r) => r.faturamento > 0 && r.fat_por_lead !== null);
    if (comFat.length) {
      const melhor = comFat.reduce((a, r) => (r.fat_por_lead > a.fat_por_lead ? r : a));
      add('Eficiência', 'good', [`${melhor.canal} gera o maior faturamento por lead: `, b('por_canal', melhor, 'fat_por_lead', 'brl', wCanal(melhor)), ', com ', b('por_canal', melhor, 'tx_agend', 'pct', wCanal(melhor)), ' de agendamento.']);
    }
    const semVenda = ps.filter((r) => r.vendas === 0).map((r) => r.pre_vendas);
    if (semVenda.length) add('Atenção', 'warn', [`Sem venda no período: ${semVenda.join(', ')}.`]);
    li.filter((r) => !r.fora_funil).forEach((r) => {
      if (r.comparecimentos > r.agendamentos) add('Dados', 'info', [`Revisar no CRM: ${r.pre_vendas} · ${r.origem} tem `, b('linhas', r, 'comparecimentos', 'int', wLinha(r)), ' comparecimentos para ', b('linhas', r, 'agendamentos', 'int', wLinha(r)), ' agendamentos.']);
      if (r.vendas > r.comparecimentos || (r.pitchs !== null && r.vendas > r.pitchs)) add('Dados', 'info', [`Revisar no CRM: ${r.pre_vendas} · ${r.origem} tem `, b('linhas', r, 'vendas', 'int', wLinha(r)), ' vendas para ', b('linhas', r, 'pitchs', 'int', wLinha(r)), ' pitch(s) e ', b('linhas', r, 'comparecimentos', 'int', wLinha(r)), ' comparecimento(s).']);
    });
  });

  // seletor de período (topo)
  dash.draw('live-instagram', (el) => {
    const periodo = (ok('periodo_atual') || [])[0];
    el.hidden = periodo?.periodo !== '2026-12-01_2026-12-06';
  });

  dash.draw('seletor-periodo', (sel) => {
    const d = dash.data('periodos');
    const atual = ok('periodo_atual');
    const lista = d.status === 'ok' && Array.isArray(d.data)
      ? d.data.filter((p) => p.periodo_inicio && p.periodo_fim).sort((a, b) => String(b.periodo_fim).localeCompare(String(a.periodo_fim)) || String(b.periodo_inicio).localeCompare(String(a.periodo_inicio)))
      : [];
    sel.replaceChildren(...lista.map((p) => new Option(`${dd(p.periodo_inicio)} → ${dd(p.periodo_fim)}`, p.id)));
    if (atual && atual.length && atual[0].virtual) sel.prepend(new Option(`${dd(atual[0].periodo_inicio)} → ${dd(atual[0].periodo_fim)} (sem dados)`, atual[0].periodo));
    else if (!lista.length) sel.append(new Option(d.status === 'loading' ? 'Carregando…' : 'Nenhum período salvo', ''));
    sel.value = atual && atual.length ? atual[0].periodo : '';
    sel.onchange = () => { window.mk6Funil = ''; dash.setParams({periodo: sel.value}); };
  });

  // 05 · evolução por período
  dash.draw('evolucao', (el) => {
    const rows = ok('historico');
    const atual = ok('periodo_atual');
    el.replaceChildren();
    if (!rows) { el.append(mk('p', 'x-empty', failText('historico'))); return; }
    if (!rows.length) { el.append(mk('p', 'x-empty', 'Nenhum período salvo ainda.')); return; }
    const sel = atual && atual.length ? atual[0].periodo : null;
    const leg = mk('div', 'x-evo-legend');
    const l1 = mk('span', '', 'Faturamento do período'); const i1 = mk('i'); i1.style.background = 'linear-gradient(90deg, #6E0A17, #FF2B45)'; l1.prepend(i1);
    const l2 = mk('span', '', 'Caixa coletado'); const i2 = mk('i'); i2.style.background = '#FFFFFF'; i2.style.height = '3px'; l2.prepend(i2);
    const l3 = mk('span', '', 'Conv. = vendas ÷ comparecimentos');
    leg.append(l1, l2, l3);
    el.append(leg);
    const wrap = mk('div', 'x-evo-scroll');
    el.append(wrap);
    const W0 = Math.max(260, el.clientWidth);
    const slot = Math.max(74, Math.min(150, W0 / rows.length));
    const W = Math.max(W0, slot * rows.length);
    const H = 250;
    const top = 26;
    const base = H - 52;
    const max = d3.max(rows, (r) => Math.max(r.faturamento || 0, r.caixa_coletado || 0)) || 1;
    const y = (v) => base - ((base - top) * v) / max;
    const svg = d3.select(wrap).append('svg').attr('width', W > W0 ? W : '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img')
      .attr('aria-label', 'Faturamento e caixa coletado por período');
    const grad = svg.append('defs').append('linearGradient').attr('id', 'mk6-evo-sel').attr('x1', '0').attr('x2', '0').attr('y1', '1').attr('y2', '0');
    grad.append('stop').attr('offset', '0%').attr('stop-color', '#6E0A17');
    grad.append('stop').attr('offset', '100%').attr('stop-color', '#FF2B45');
    svg.append('line').attr('x1', 0).attr('x2', W).attr('y1', base).attr('y2', base).attr('stroke', 'rgba(255, 255, 255, .28)');
    const tip = mk('div', 'x-tip');
    tip.hidden = true;
    el.append(tip);
    rows.forEach((r, i) => {
      const cx = slot * i + slot / 2;
      const bw = Math.min(64, slot * 0.55);
      const on = r.periodo === sel;
      const g = svg.append('g');
      const yy = y(r.faturamento || 0);
      g.append('rect').attr('x', cx - bw / 2).attr('y', yy).attr('width', bw).attr('height', Math.max(0, base - yy)).attr('rx', 4).attr('class', on ? 'x-evo-bar' : 'x-evo-bar-o');
      const lbl = g.append('text').attr('x', cx).attr('y', yy - 8).attr('text-anchor', 'middle').attr('class', 'x-evo-lbl').text(fmt(r.faturamento, 'brl'));
      markEl(lbl.node(), 'historico', 'faturamento', `periodo=${encW(r.periodo)}`);
      if (lbl.node().getComputedTextLength() > slot - 6) lbl.style('font-size', '9.5px');
      if (r.caixa_coletado !== null) {
        const yc = y(r.caixa_coletado);
        g.append('line').attr('x1', cx - bw / 2 - 6).attr('x2', cx + bw / 2 + 6).attr('y1', yc).attr('y2', yc).attr('class', 'x-evo-caixa');
      }
      g.append('text').attr('x', cx).attr('y', base + 18).attr('text-anchor', 'middle').attr('class', on ? 'x-evo-x x-on' : 'x-evo-x').text(r.rotulo);
      const cvt = g.append('text').attr('x', cx).attr('y', base + 36).attr('text-anchor', 'middle').attr('class', 'x-evo-conv').text('conv. ');
      markEl(cvt.append('tspan').text(fmt(r.tx_conv, 'pct')).node(), 'historico', 'tx_conv', `periodo=${encW(r.periodo)}`);
      g.append('rect').attr('x', cx - slot / 2).attr('y', 0).attr('width', slot).attr('height', H).attr('fill', 'transparent')
        .on('mousemove', (event) => {
          const linhas = [
            `Leads ${fmt(r.leads, 'int')} · Agend. ${fmt(r.agendamentos, 'int')} · Comparec. ${fmt(r.comparecimentos, 'int')}`,
            `Pitchs ${fmt(r.pitchs, 'int')} · Vendas ${fmt(r.vendas, 'int')}`,
            `Faturamento ${fmt(r.faturamento, 'brl')}`,
            `Caixa coletado ${fmt(r.caixa_coletado, 'brl')}`,
            `Tx. Agend. ${fmt(r.tx_agend, 'pct')} · Conversão ${fmt(r.tx_conv, 'pct')}`,
          ];
          tip.replaceChildren(mk('strong', '', `${dd(r.periodo_inicio)} → ${dd(r.periodo_fim)}`), ...linhas.map((l) => mk('div', '', l)));
          tip.hidden = false;
          const box = el.getBoundingClientRect();
          let x = event.clientX - box.left + 14;
          if (x + 250 > box.width) x = Math.max(0, event.clientX - box.left - 260);
          tip.style.left = `${x}px`;
          tip.style.top = `${event.clientY - box.top + 14}px`;
        })
        .on('mouseleave', () => { tip.hidden = true; });
    });
  });

  // 05 · pré-vendas individual (métricas de um pré-vendas em cada funil)
  if (window.mk6Sdr === undefined) window.mk6Sdr = '';
  const sdrNomes = () => {
    const rk = ok('ranking_sdr') || [];
    const sf = ok('sdr_funil') || [];
    const nomes = rk.map((r) => r.pre_vendas).filter(Boolean);
    sf.forEach((r) => { if (r.pre_vendas && !nomes.includes(r.pre_vendas)) nomes.push(r.pre_vendas); });
    return nomes.sort((a, b) => a.localeCompare(b));
  };
  const sdrAtual = () => {
    const nomes = sdrNomes();
    if (!nomes.includes(window.mk6Sdr)) window.mk6Sdr = nomes[0] || '';
    return window.mk6Sdr;
  };
  const redesenharSdr = () => { dash.draw('sdr-abas'); dash.draw('sdr-referencia'); dash.draw('sdr-cartao'); dash.draw('sdr-funil-corpo'); dash.draw('sdr-funil-total'); };
  dash.draw('sdr-abas', (box) => {
    const nomes = sdrNomes();
    const atual = sdrAtual();
    if (!nomes.length) { box.replaceChildren(mk('span', 'x-empty', failText('ranking_sdr'))); return; }
    box.replaceChildren(...nomes.map((nome) => {
      const b = mk('button', nome === atual ? 'x-tab is-on' : 'x-tab', nome);
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(nome === atual));
      b.addEventListener('click', () => { window.mk6Sdr = nome; redesenharSdr(); });
      return b;
    }));
  });
  const sdrTotal = (rows) => {
    const div = (a, b) => (b ? a / b : null);
    const t = {leads: 0, agendamentos: 0, comparecimentos: 0, pitchs: 0, vendas: 0, faturamento: 0};
    let vendasFunil = 0;
    rows.forEach((r) => { Object.keys(t).forEach((k) => { t[k] += Number(r[k]) || 0; }); if (!r.fora_funil) vendasFunil += Number(r.vendas) || 0; });
    t.faturamento = Math.round(t.faturamento * 100) / 100;
    const semTaxaPitch = rows.some((r) => r.pitch_parcial);
    return {
      ...t,
      pitchs: rows.length && rows.every((r) => r.pitchs === null) ? null : t.pitchs,
      tx_agend: div(t.agendamentos, t.leads),
      tx_comparec: div(t.comparecimentos, t.agendamentos),
      tx_pitch: semTaxaPitch ? null : div(t.pitchs, t.comparecimentos),
      tx_fech: semTaxaPitch ? null : div(vendasFunil, t.pitchs),
      tx_conv: div(vendasFunil, t.comparecimentos),
      part_fat_sdr: t.faturamento ? 1 : null,
    };
  };
  dash.draw('sdr-referencia', (p) => {
    const rows = ok('sdr_funil');
    p.replaceChildren();
    if (!rows) { p.textContent = failText('sdr_funil'); return; }
    const nome = sdrAtual();
    if (!nome) { p.textContent = '—'; return; }
    const meus = rows.filter((r) => r.pre_vendas === nome);
    if (!meus.length) { p.append(mk('span', 'x-ref-k', nome), document.createTextNode('sem lançamentos no período escolhido')); return; }
    const t = sdrTotal(meus);
    p.append(mk('span', 'x-ref-k', `${nome} · todos os funis`));
    [['leads', 'Leads', 'int'], ['vendas', 'Vendas', 'int'], ['faturamento', 'Faturamento', 'brl'], ['tx_conv', 'Tx. Conversão', 'pct']].forEach(([k, rot, f], i) => {
      if (i) p.append(document.createTextNode('  ·  '));
      p.append(document.createTextNode(`${rot} `), mk('b', '', fmt(t[k], f)));
    });
  });
  const COLS_SDR_FUNIL = [['canal', 'txt'], ['leads', 'int'], ['agendamentos', 'int'], ['comparecimentos', 'int'], ['pitchs', 'int'], ['vendas', 'int'], ['faturamento', 'brl'], ['tx_agend', 'pct'], ['tx_comparec', 'pct'], ['tx_pitch', 'pct'], ['tx_fech', 'pct'], ['tx_conv', 'pct'], ['part_fat_sdr', 'pct']];
  const COMPARA_SDR = ['tx_agend', 'tx_comparec', 'tx_pitch', 'tx_fech', 'tx_conv'];
  dash.draw('sdr-funil-corpo', (tb) => {
    const rows = ok('sdr_funil');
    const canais = ok('sdr_por_canal') || [];
    tb.replaceChildren();
    const vazio = (txt) => { const tr = tb.insertRow(); const td = tr.insertCell(); td.colSpan = COLS_SDR_FUNIL.length; td.className = 'x-empty'; td.textContent = txt; };
    if (!rows) { vazio(failText('sdr_funil')); return; }
    const nome = sdrAtual();
    const meus = rows.filter((r) => r.pre_vendas === nome).sort((a, b) => b.faturamento - a.faturamento || b.leads - a.leads);
    const periodoLive = (ok('sdr_periodos') || []).some((p) =>
      p.situacao === 'usado' && p.periodo_inicio <= '2026-12-01' && p.periodo_fim >= '2026-12-06');
    // A Live tem atribuição individual parcial e é registrada separadamente do CRM.
    if (periodoLive && !rows.some((r) => r.canal === 'Live do Instagram')) {
      if (nome === 'João Sávio') meus.push({pre_vendas: nome, canal: 'Live do Instagram', leads: 7, comparecimentos: 2, pitchs: 2, tx_pitch: 1, suplementar: true});
      if (nome === 'Sophia') meus.push({pre_vendas: nome, canal: 'Live do Instagram', leads: 2, suplementar: true});
    }
    if (!meus.length) { vazio(nome ? `${nome} não tem lançamentos no período escolhido.` : '—'); return; }
    meus.forEach((r) => {
      const ref = canais.find((c) => c.canal === r.canal);
      const tr = tb.insertRow();
      tr.setAttribute('data-key', `${enc(r.pre_vendas)},${enc(r.canal)}`);
      COLS_SDR_FUNIL.forEach(([k, f]) => {
        const td = tr.insertCell();
        if (k === 'pitchs' && r.pitch_informado === 'nao') { td.textContent = 'n/i'; return; }
        td.textContent = k === 'canal' && r.suplementar ? r.canal + ' (dados à parte)' : fmt(r[k], f);
        if (k === 'part_fat_sdr') return;
        if (f === 'pct' && r[k] !== null && r[k] > 1) { td.classList.add('x-flag'); return; }
        if (COMPARA_SDR.includes(k) && ref && r[k] !== null && ref[k] !== null && ref[k] !== undefined && Math.abs(r[k] - ref[k]) > 1e-9) td.classList.add(r[k] > ref[k] ? 'x-up' : 'x-down');
      });
    });
    ordenarTabela(tb);
  });
  dash.draw('sdr-funil-total', (tf) => {
    const rows = ok('sdr_funil');
    tf.replaceChildren();
    if (!rows) return;
    const meus = rows.filter((r) => r.pre_vendas === sdrAtual());
    if (!meus.length) return;
    const t = sdrTotal(meus);
    const tr = tf.insertRow();
    COLS_SDR_FUNIL.forEach(([k, f]) => {
      const td = tr.insertCell();
      td.textContent = k === 'canal' ? 'Total' : fmt(t[k], f);
    });
  });

  // filtros de período das seções 03 e 05: mesmo comportamento do filtro da visão geral (seção 04);
  // os campos ficam fora de drawings e só ajustam value/hidden
  const ligarFiltroPeriodo = (pref, chIni, chFim) => {
    const msg = (id, show) => { document.querySelectorAll(`#${pref}-${id}`).forEach((p) => { p.hidden = !show; }); };
    dash.draw(`${pref}-periodos-lista`, (el) => {
      const rows = ok(`${pref}_periodos`);
      if (!rows) {
        el.textContent = failText(`${pref}_periodos`);
        ['nota-topo', 'vazio', 'aviso-fora', 'aviso-contido', 'aviso-sobreposto'].forEach((id) => msg(id, false));
        return;
      }
      const filtro = rows.some((r) => r.modo === 'filtro');
      const usados = rows.filter((r) => r.situacao === 'usado');
      el.textContent = usados.length ? usados.map((r) => `${dd(r.periodo_inicio)} → ${dd(r.periodo_fim)}`).join('  +  ') : '—';
      msg('nota-topo', !filtro && usados.length > 0);
      msg('vazio', filtro && !usados.length);
      msg('aviso-fora', filtro && rows.some((r) => r.situacao === 'fora_parcial'));
      msg('aviso-contido', filtro && rows.some((r) => r.situacao === 'contido'));
      msg('aviso-sobreposto', usados.some((r) => r.sobreposto));
    });
    const inteira = (el) => !!(el && el.value && el.validity.valid);
    const mostrar = () => {
      const prm = dash.params() || {};
      [[`${pref}-inicio`, chIni], [`${pref}-fim`, chFim]].forEach(([id, k]) => {
        document.querySelectorAll(`#${id}`).forEach((el) => { if (document.activeElement !== el) el.value = prm[k] || ''; });
      });
    };
    const limpar = () => { const v = {}; v[chIni] = ''; v[chFim] = ''; dash.setParams(v); };
    const aplicar = () => {
      const a = document.querySelector(`#${pref}-inicio`);
      const b = document.querySelector(`#${pref}-fim`);
      if (!a || !b) return;
      if (!a.value && !b.value) { msg('erro-datas', false); limpar(); return; }
      if (!inteira(a) || !inteira(b)) return;
      if (a.value > b.value) { msg('erro-datas', true); return; }
      msg('erro-datas', false);
      const v = {}; v[chIni] = a.value; v[chFim] = b.value; dash.setParams(v);
    };
    document.querySelectorAll(`#${pref}-inicio, #${pref}-fim`).forEach((el) => {
      el.addEventListener('change', aplicar);
      el.addEventListener('blur', () => {
        if (inteira(el)) return;
        const prm = dash.params() || {};
        const v = el.id === `${pref}-inicio` ? prm[chIni] : prm[chFim];
        if (v) el.value = v;
      });
    });
    document.querySelectorAll(`#${pref}-limpar`).forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll(`#${pref}-inicio, #${pref}-fim`).forEach((el) => { el.value = ''; });
        msg('erro-datas', false);
        limpar();
      });
    });
    dash.onData(mostrar);
  };
  ligarFiltroPeriodo('funil', 'funil_inicio', 'funil_fim');
  ligarFiltroPeriodo('sdr', 'sdr_inicio', 'sdr_fim');

  const CORPO_DA_TABELA = {'tabela-canais': 'canais-corpo', 'tabela-pre-vendas': 'pre-vendas-corpo', 'tabela-geral-pre-vendas': 'geral-sdr-corpo', 'tabela-sdr-funil': 'sdr-funil-corpo'};
  Object.entries(CORPO_DA_TABELA).forEach(([id, corpo]) => {
    document.querySelectorAll(`#${id} thead th`).forEach((th, i) => {
      th.tabIndex = 0;
      const clicar = () => {
        const est = window.mk6Ordem[id];
        const primeiroTexto = i === 0 || (id === 'tabela-pre-vendas' && i === 1);
        window.mk6Ordem[id] = est && est.col === i ? {col: i, dir: -est.dir} : {col: i, dir: primeiroTexto ? 1 : -1};
        dash.draw(corpo);
      };
      th.addEventListener('click', clicar);
      th.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); clicar(); } });
    });
  });
  document.querySelectorAll('#btn-extras-03').forEach((btn) => {
    btn.addEventListener('click', () => {
      const t = document.querySelector('#tabela-pre-vendas');
      if (!t) return;
      const mostrar = t.classList.contains('x-sem-extras');
      t.classList.toggle('x-sem-extras', !mostrar);
      btn.setAttribute('aria-pressed', String(mostrar));
      btn.classList.toggle('is-on', mostrar);
    });
  });
  // ===== 8 · frase do topo =====
  dash.draw('resumo', (el) => {
    const p = (ok('periodo_atual') || [])[0];
    const t = (ok('totais') || [])[0];
    const canais = ok('por_canal') || [];
    el.replaceChildren();
    if (!p || !t) { el.textContent = '—'; return; }
    const b = (txt, cls) => mk('b', cls || '', txt);
    const tx = (s0) => document.createTextNode(s0);
    const semCaixa = p.caixa_coletado === null || p.caixa_coletado === undefined;
    const caixa = Number(semCaixa ? t.faturamento : p.caixa_coletado) || 0;
    el.append(tx('De '), b(dd(p.periodo_inicio)), tx(' a '), b(dd(p.periodo_fim)), tx(', '));
    if (caixa > 0 || t.vendas > 0) {
      el.append(tx('a operação coletou '), b(fmt(caixa, 'brl'), 'x-hl'));
      if (Math.abs(caixa - (t.faturamento || 0)) > 0.005) el.append(tx(' ('), b(fmt(t.faturamento, 'brl')), tx(' atribuídos aos pré-vendas)'));
      if (semCaixa) el.append(tx(' pelos pré-vendas (caixa total da empresa não medido)'));
      el.append(tx(' em '), b(fmt(t.vendas, 'int')), tx(t.vendas === 1 ? ' venda' : ' vendas'), tx(', a partir de '), b(fmt(t.leads, 'int')), tx(' leads. '));
    } else {
      el.append(tx('a operação recebeu '), b(fmt(t.leads, 'int')), tx(' leads e ainda não tem vendas no período. '));
    }
    const top = canais.find((c) => (c.faturamento || 0) > 0);
    if (top) el.append(tx('O canal que mais faturou foi '), b(top.canal), tx(', e a '));
    else el.append(tx('Ainda não há caixa atribuído a nenhum canal; a '));
    el.append(tx('conversão de reunião em venda ficou em '), b(fmt(t.tx_conv, 'pct')), tx('.'));
  });

  // ===== 3 · nota do caixa total =====
  dash.draw('caixa-nota', (el) => {
    const p = (ok('periodo_atual') || [])[0];
    const t = (ok('totais') || [])[0];
    if (!p || !t) { el.textContent = 'recebido no período'; return; }
    if (p.caixa_coletado === null || p.caixa_coletado === undefined) { el.textContent = 'não medido no período'; return; }
    const dif = Math.round(((Number(p.caixa_coletado) || 0) - (t.faturamento || 0)) * 100) / 100;
    el.replaceChildren();
    if (dif > 0) el.append(mk('b', '', fmt(dif, 'brl')), document.createTextNode(' sem pré-vendas atribuído'));
    else el.textContent = 'recebido no período';
  });

  // ===== 1 · comparação com o mês anterior no mesmo ponto =====
  dash.draw('delta', (el) => {
    const c = (ok('comparativo') || [])[0];
    const k = el.getAttribute('data-campo');
    el.replaceChildren();
    el.className = 'x-delta';
    if (!c || !c.tem_anterior) return;
    const v = c[`var_${k}`];
    if (v === null || v === undefined) {
      el.textContent = `antes: ${fmt(c[`ant_${k}`], k === 'faturamento' ? 'brl' : 'int')}`;
      return;
    }
    el.classList.add(v >= 0 ? 'x-sobe' : 'x-desce');
    el.textContent = `${v >= 0 ? '▲' : '▼'} ${Math.round(Math.abs(v) * 100)}% vs ${c.rotulo_anterior}`;
  });
  dash.draw('comparativo-nota', (el) => {
    const c = (ok('comparativo') || [])[0];
    if (!c) { el.textContent = ''; el.hidden = true; return; }
    el.hidden = false;
    el.textContent = c.tem_anterior
      ? `Setas nos cartões: ${c.rotulo_atual} comparado com ${c.rotulo_anterior}, os mesmos dias do mês anterior, pelos dados diários do CRM. Dados até ${dd(c.ate)}.`
      : `Dados diários do CRM até ${dd(c.ate)}. Sem dados do mês anterior para comparar.`;
  });

  // ===== 2 · metas e ritmo =====
  const barraMeta = (m, compacta) => {
    const box = mk('div', compacta ? 'x-meta x-meta-c' : 'x-meta');
    const topo = mk('div', 'x-meta-top');
    topo.append(mk('span', 'x-meta-nome', m.escopo === 'empresa' ? 'Empresa' : m.pre_vendas));
    const st = mk('span', 'x-meta-st');
    if (m.diferenca !== null) {
      const frente = m.diferenca >= 0;
      st.classList.add(frente ? 'x-sobe' : 'x-desce');
      st.textContent = `${fmt(Math.abs(m.diferenca), 'brl')} ${frente ? 'à frente' : 'atrás'} do ritmo`;
    }
    topo.append(st);
    box.append(topo);
    const trilho = mk('div', 'x-meta-trilho');
    const pct = Math.max(0, Math.min(1, m.pct || 0));
    const fill = mk('div', 'x-meta-fill'); fill.style.width = `${(pct * 100).toFixed(1)}%`;
    trilho.append(fill);
    if (m.esperado !== null && m.alvo) { const mark = mk('div', 'x-meta-mark'); mark.style.left = `${Math.min(100, (m.esperado / m.alvo) * 100).toFixed(1)}%`; mark.title = `Deveria estar em ${fmt(m.esperado, 'brl')}`; trilho.append(mark); }
    box.append(trilho);
    const nums = mk('div', 'x-meta-nums');
    const item = (rot, val) => { const s0 = mk('span'); s0.append(document.createTextNode(`${rot} `), mk('b', '', val)); return s0; };
    nums.append(item('Realizado', fmt(m.realizado, 'brl')), item('Meta', fmt(m.alvo, 'brl')), item('Deveria estar', fmt(m.esperado, 'brl')), item('Projeção do mês', fmt(m.projecao, 'brl')));
    if (!compacta) nums.append(item('Falta', `${fmt(m.falta, 'brl')} em ${m.du_restantes} dias úteis`));
    box.append(nums);
    return box;
  };
  dash.draw('metas', (el) => {
    const rows = ok('metas_periodo');
    el.replaceChildren();
    if (!rows) { el.append(mk('p', 'x-empty', failText('metas_periodo'))); return; }
    if (!rows.length) { el.append(mk('p', 'x-empty', 'Sem metas cadastradas para este período.')); return; }
    const emp = rows.find((r) => r.escopo === 'empresa');
    if (emp) el.append(barraMeta(emp, false));
    const pessoas = rows.filter((r) => r.escopo !== 'empresa');
    if (pessoas.length) {
      const grade = mk('div', 'x-metas-grade');
      pessoas.forEach((m) => grade.append(barraMeta(m, true)));
      el.append(grade);
    }
    const r0 = rows[0];
    el.append(mk('p', 'x-meta-rodape', `Metas de caixa do CRM. Dados até ${dd(r0.ate)}: ${r0.du_passados} de ${r0.du_total} dias úteis (segunda a sexta, sem contar feriados). A linha branca na barra marca onde deveria estar hoje.`));
  });

  // ===== 4 · cartão do pré-vendas (seção 05) =====
  dash.draw('sdr-cartao', (el) => {
    const rows = ok('sdr_funil');
    el.replaceChildren();
    if (!rows) { el.append(mk('p', 'x-empty', failText('sdr_funil'))); return; }
    const nome = sdrAtual();
    const meus = rows.filter((r) => r.pre_vendas === nome);
    if (!nome || !meus.length) { el.hidden = true; return; }
    el.hidden = false;
    const t = sdrTotal(meus);
    const grade = mk('div', 'x-cartao-grade');
    // funil visual
    const funil = mk('div', 'x-mini-funil');
    funil.append(mk('h4', '', `Funil de ${nome}`));
    const etapas = [['Leads', t.leads, null], ['Agendamentos', t.agendamentos, t.tx_agend], ['Comparecimentos', t.comparecimentos, t.tx_comparec], ['Pitchs', t.pitchs, t.tx_pitch], ['Vendas', t.vendas, t.tx_fech]];
    const base = Math.max(1, t.leads, t.agendamentos);
    etapas.forEach(([rot, v, taxa]) => {
      const linha = mk('div', 'x-mf-linha');
      linha.append(mk('span', 'x-mf-rot', rot));
      const tr0 = mk('div', 'x-mf-trilho'); const b0 = mk('div', 'x-mf-barra'); b0.style.width = `${Math.max(v > 0 ? 2 : 0, (v / base) * 100).toFixed(1)}%`; tr0.append(b0);
      linha.append(tr0, mk('span', 'x-mf-v', fmt(v, 'int')), mk('span', 'x-mf-tx', taxa === null ? '' : fmt(taxa, 'pct')));
      funil.append(linha);
    });
    grade.append(funil);
    // destaques
    const lado = mk('div', 'x-cartao-lado');
    const canais = ok('sdr_por_canal') || [];
    const elegiveis = meus.filter((r) => !r.fora_funil && r.leads >= 5 && r.tx_agend !== null);
    const destaque = (rot, r) => { const d = mk('div', 'x-dest'); d.append(mk('span', 'x-dest-k', rot)); if (!r) { d.append(mk('span', 'x-dest-v', '—')); return d; } d.append(mk('span', 'x-dest-v', r.canal)); const ref = canais.find((c) => c.canal === r.canal); d.append(mk('span', 'x-dest-s', `agendamento ${fmt(r.tx_agend, 'pct')} · média do funil ${ref ? fmt(ref.tx_agend, 'pct') : '—'}`)); return d; };
    if (elegiveis.length) {
      const ord = elegiveis.slice().sort((a, b) => b.tx_agend - a.tx_agend);
      lado.append(destaque('Funil mais forte', ord[0]));
      lado.append(destaque('Funil mais fraco', ord.length > 1 ? ord[ord.length - 1] : null));
    } else {
      lado.append(mk('p', 'x-empty', 'Funil mais forte e mais fraco aparecem a partir de 5 leads no funil.'));
    }
    const dia = (ok('sdr_diario') || []).find((x) => x.pre_vendas === nome);
    const ns = mk('div', 'x-dest');
    ns.append(mk('span', 'x-dest-k', 'No-show · reagendamentos · desmarcadas'));
    ns.append(mk('span', 'x-dest-v', dia ? `${fmt(dia.no_shows, 'int')} · ${fmt(dia.reagendamentos, 'int')} · ${fmt(dia.desmarcadas, 'int')}` : '—'));
    ns.append(mk('span', 'x-dest-s', dia ? `% no-show ${fmt(dia.tx_noshow, 'pct')} · dados diários do CRM` : 'sem dados diários do CRM no período'));
    lado.append(ns);
    const meta = (ok('metas_periodo') || []).find((m) => m.escopo !== 'empresa' && m.pre_vendas === nome);
    if (meta) { const mt = mk('div', 'x-dest'); mt.append(mk('span', 'x-dest-k', 'Meta de caixa do mês (período do topo)')); mt.append(barraMeta(meta, true)); lado.append(mt); }
    grade.append(lado);
    el.append(grade);
  });

  // ===== 9 · evolução dia a dia =====
  dash.draw('evolucao-diaria', (el) => {
    const rows = ok('diario_periodo');
    el.replaceChildren();
    if (!rows) { el.append(mk('p', 'x-empty', failText('diario_periodo'))); return; }
    if (!rows.length) { el.append(mk('p', 'x-empty', 'Sem dados diários do CRM para o período escolhido no topo.')); return; }
    const leg = mk('div', 'x-evo-legend');
    const item = (txt, cor, alto) => { const s0 = mk('span', '', txt); const i0 = mk('i'); i0.style.background = cor; if (alto) i0.style.height = alto; s0.prepend(i0); return s0; };
    leg.append(item('Leads', 'rgba(255, 255, 255, .28)'), item('Agendamentos', '#E8152E', '3px'), item('Comparecimentos', '#FFFFFF', '3px'), item('Dia com venda', '#FF6B78'));
    el.append(leg);
    const W = Math.max(280, el.clientWidth);
    const H = 230, top = 18, base = H - 34, esq = 34;
    const per = (ok('periodo_atual') || [])[0];
    const totalDias = per ? Math.round((Date.parse(`${per.periodo_fim}T12:00:00Z`) - Date.parse(`${per.periodo_inicio}T12:00:00Z`)) / 864e5) + 1 : rows.length;
    const n = Math.max(rows.length, Math.min(62, totalDias));
    const slot = (W - esq - 8) / n;
    const maxL = d3.max(rows, (r) => Math.max(r.leads, r.agendamentos, r.comparecimentos)) || 1;
    const y = (v) => base - ((base - top) * v) / maxL;
    const svg = d3.select(el).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', 'Leads, agendamentos e comparecimentos por dia');
    const ticks = d3.ticks(0, maxL, 4);
    ticks.forEach((tk) => {
      svg.append('line').attr('x1', esq).attr('x2', W - 8).attr('y1', y(tk)).attr('y2', y(tk)).attr('stroke', 'rgba(255, 255, 255, .08)');
      svg.append('text').attr('x', esq - 6).attr('y', y(tk) + 4).attr('text-anchor', 'end').attr('class', 'x-evo-x').text(fmt(tk, 'int'));
    });
    const cx = (i) => esq + slot * i + slot / 2;
    const bw = Math.max(3, Math.min(26, slot * 0.6));
    rows.forEach((r, i) => {
      svg.append('rect').attr('x', cx(i) - bw / 2).attr('y', y(r.leads)).attr('width', bw).attr('height', Math.max(0, base - y(r.leads))).attr('rx', 3).attr('fill', 'rgba(255, 255, 255, .22)');
      if (r.vendas > 0) svg.append('circle').attr('cx', cx(i)).attr('cy', top - 6).attr('r', 4).attr('fill', '#FF6B78');
    });
    const passo = Math.ceil(n / 16);
    const dia0 = per ? per.periodo_inicio : rows[0].data;
    for (let i = 0; i < n; i += 1) {
      if (i % passo !== 0 && i !== n - 1) continue;
      const d0 = new Date(`${dia0}T12:00:00Z`); d0.setUTCDate(d0.getUTCDate() + i);
      svg.append('text').attr('x', cx(i)).attr('y', base + 16).attr('text-anchor', 'middle').attr('class', 'x-evo-x').text(d0.toISOString().slice(8, 10));
    }
    const linha = (k, cor) => {
      const ln = d3.line().x((_, i) => cx(i)).y((r) => y(r[k]));
      svg.append('path').attr('d', ln(rows)).attr('fill', 'none').attr('stroke', cor).attr('stroke-width', 2.2);
      rows.forEach((r, i) => svg.append('circle').attr('cx', cx(i)).attr('cy', y(r[k])).attr('r', n > 20 ? 2 : 3).attr('fill', cor));
    };
    if (rows.length < n) {
      const xu = cx(rows.length - 1) + slot / 2;
      svg.append('line').attr('x1', xu).attr('x2', xu).attr('y1', top).attr('y2', base).attr('stroke', 'rgba(255, 255, 255, .35)').attr('stroke-dasharray', '3 4');
      svg.append('text').attr('x', xu + 6).attr('y', top + 10).attr('class', 'x-evo-x').text(`dados até ${dd(rows[rows.length - 1].data)}`);
    }
    linha('agendamentos', '#E8152E');
    linha('comparecimentos', '#FFFFFF');
    svg.append('line').attr('x1', esq).attr('x2', W - 8).attr('y1', base).attr('y2', base).attr('stroke', 'rgba(255, 255, 255, .28)');
    const tip = mk('div', 'x-tip'); tip.hidden = true; el.append(tip);
    rows.forEach((r, i) => {
      svg.append('rect').attr('x', esq + slot * i).attr('y', 0).attr('width', slot).attr('height', H).attr('fill', 'transparent')
        .on('mousemove', (event) => {
          tip.replaceChildren(mk('strong', '', dd(r.data)),
            mk('div', '', `Leads ${fmt(r.leads, 'int')} · Agend. ${fmt(r.agendamentos, 'int')} · Comparec. ${fmt(r.comparecimentos, 'int')}`),
            mk('div', '', `Pitchs ${fmt(r.pitchs, 'int')} · Vendas ${fmt(r.vendas, 'int')} · Caixa ${fmt(r.faturamento, 'brl')}`),
            mk('div', '', `No-show ${fmt(r.no_shows, 'int')} · Reagend. ${fmt(r.reagendamentos, 'int')} · Desmarc. ${fmt(r.desmarcadas, 'int')}`));
          tip.hidden = false;
          const box = el.getBoundingClientRect();
          let x = event.clientX - box.left + 14;
          if (x + 260 > box.width) x = Math.max(0, event.clientX - box.left - 270);
          tip.style.left = `${x}px`;
          tip.style.top = `${event.clientY - box.top + 14}px`;
        })
        .on('mouseleave', () => { tip.hidden = true; });
    });
  });

  // ===== 6 · modo apresentação e PDF =====
  const apres = {on: false, i: 0, slides: [], escondidos: []};
  const montarSlides = () => {
    const blocoTopo = ['#titulo', '#indicadores', '.x-comp-nota', '#metas-mes'].map((q) => document.querySelector(q)).filter(Boolean);
    const secoes = [...document.querySelectorAll('#painel > section.x-sec')].filter((s0) => s0.id !== 'atualizar');
    return [blocoTopo].concat(secoes.map((s0) => [s0]));
  };
  dash.draw('apres-contador', (el) => { el.textContent = apres.on ? `${apres.i + 1} / ${apres.slides.length}` : '—'; });
  const mostrarSlide = (i) => {
    apres.i = Math.max(0, Math.min(apres.slides.length - 1, i));
    const vis = new Set(apres.slides[apres.i]);
    apres.slides.flat().forEach((e) => { e.hidden = !vis.has(e); });
    dash.draw('apres-contador');
    window.scrollTo(0, 0);
    window.dispatchEvent(new Event('resize'));
  };
  const entrarApres = () => {
    const painel = document.querySelector('#painel');
    if (!painel) return;
    apres.slides = montarSlides();
    apres.escondidos = ['#meses-salvos', '.x-defs'].map((q) => document.querySelector(q)).filter((e) => e && !e.hidden);
    apres.escondidos.forEach((e) => { e.hidden = true; });
    apres.on = true;
    painel.classList.add('x-apresentando');
    document.querySelectorAll('#apres-nav').forEach((n0) => { n0.hidden = false; });
    if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
    mostrarSlide(0);
  };
  const sairApres = () => {
    if (!apres.on) return;
    apres.on = false;
    apres.slides.flat().forEach((e) => { e.hidden = false; });
    apres.escondidos.forEach((e) => { e.hidden = false; });
    document.querySelector('#painel')?.classList.remove('x-apresentando');
    document.querySelectorAll('#apres-nav').forEach((n0) => { n0.hidden = true; });
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
    dash.draw('apres-contador');
    window.dispatchEvent(new Event('resize'));
  };
  document.querySelectorAll('#btn-apresentar').forEach((b0) => b0.addEventListener('click', entrarApres));
  document.querySelectorAll('#apres-ant').forEach((b0) => b0.addEventListener('click', () => mostrarSlide(apres.i - 1)));
  document.querySelectorAll('#apres-prox').forEach((b0) => b0.addEventListener('click', () => mostrarSlide(apres.i + 1)));
  document.querySelectorAll('#apres-sair').forEach((b0) => b0.addEventListener('click', sairApres));
  document.addEventListener('keydown', (e) => {
    if (!apres.on) return;
    const alvo = e.target;
    if (alvo && (alvo.tagName === 'INPUT' || alvo.tagName === 'SELECT' || alvo.tagName === 'TEXTAREA')) return;
    if (['ArrowRight', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); mostrarSlide(apres.i + 1); }
    else if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); mostrarSlide(apres.i - 1); }
    else if (e.key === 'Escape') sairApres();
  });
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && apres.on) sairApres(); });
  document.querySelectorAll('#btn-pdf').forEach((b0) => b0.addEventListener('click', () => { sairApres(); setTimeout(() => window.print(), 50); }));

  window.addEventListener('beforeprint', () => { if (window.mk6Funil) { window.mk6Funil = ''; redesenhar(); } });
})();
