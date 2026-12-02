(function () {
  const COL = 'data/painel/linhas';
  const PER = 'data/painel/periodos';
  const CANAIS_PADRAO = ['Anúncio', 'Isca Gratuita', 'Social Selling', 'Indicação'];
  const INTS = [['leads', 'Leads'], ['agendamentos', 'Agend.'], ['comparecimentos', 'Comparec.'], ['pitchs', 'Pitchs'], ['vendas', 'Vendas']];
  const M = () => window.mk6;
  const novoId = (periodo) => `${periodo}~${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  const parseNum = (s) => {
    let t = String(s === undefined || s === null ? '' : s).trim().replace(/^R\$\s*/i, '').replace(/\s/g, '');
    if (t === '') return 0;
    if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
    const n = Number(t);
    return Number.isFinite(n) ? n : NaN;
  };
  const moneyIn = (v) => (v === null || v === undefined || v === '' ? '' : String(Math.round(Number(v) * 100) / 100).replace('.', ','));
  const getDb = async () => {
    const db = await claude.use('db');
    if (!db) throw new Error('sem acesso');
    return db;
  };
  const periodosValidos = () => {
    const d = dash.data('periodos');
    return d.status === 'ok' && Array.isArray(d.data) ? d.data.filter((p) => p.periodo_inicio && p.periodo_fim) : [];
  };
  const linhasSalvas = () => {
    const d = dash.data('linhas_salvas');
    return d.status === 'ok' && Array.isArray(d.data) ? d.data : [];
  };

  function input(cls, k, value, attrs) {
    const el = document.createElement('input');
    el.className = cls;
    el.setAttribute('data-k', k);
    Object.entries(attrs || {}).forEach(([a, v]) => el.setAttribute(a, v));
    el.value = value;
    return el;
  }

  function addRow(tbody, r) {
    const tr = tbody.insertRow();
    if (r.id) tr.setAttribute('data-id', r.id);
    const cell = (node) => { const td = tr.insertCell(); td.append(node); return td; };
    cell(input('x-in', 'pre_vendas', r.pre_vendas || '', {placeholder: 'Nome', 'aria-label': 'Pré-vendas'}));
    cell(input('x-in', 'origem', r.origem || '', {placeholder: 'Ex.: Anúncio', 'aria-label': 'Origem'}));
    cell(input('x-in', 'canal', r.canal || '', {list: 'mk6-canais', placeholder: 'Canal', 'aria-label': 'Canal'}));
    INTS.forEach(([k, nome]) => cell(input('x-in', k, String(Number(r[k]) || 0), {type: 'number', min: '0', step: '1', inputmode: 'numeric', 'aria-label': nome})));
    cell(input('x-in x-in-fat', 'faturamento', moneyIn(r.faturamento || 0), {inputmode: 'decimal', placeholder: '0,00', 'aria-label': 'Faturamento'}));
    const chk = input('', 'pitch_informado', '', {type: 'checkbox', 'aria-label': 'Pitch informado'});
    chk.checked = r.pitch_informado !== 'nao';
    cell(chk);
    const x = document.createElement('button');
    x.type = 'button';
    x.className = 'x-ed-x';
    x.title = 'Remover linha';
    x.setAttribute('aria-label', 'Remover linha');
    x.textContent = '×';
    x.addEventListener('click', () => {
      const del = tr.getAttribute('data-del') === '1';
      if (!tr.getAttribute('data-id') && !del) { tr.remove(); return; }
      tr.setAttribute('data-del', del ? '0' : '1');
      tr.classList.toggle('x-del', !del);
      tr.classList.add('x-mod');
    });
    cell(x);
    return tr;
  }

  function construir(el, st, p, rows) {
    const {mk, dd} = M();
    el.replaceChildren();
    const head = mk('div', 'x-ed-head');
    const t = mk('div');
    t.append(mk('div', 'x-ed-title', `Editando: ${dd(p.periodo_inicio)} → ${dd(p.periodo_fim)}`));
    t.append(mk('div', 'x-msg x-info', 'Para editar outro período, troque no seletor do topo.'));
    if (p.virtual) t.append(mk('div', 'x-msg x-info', 'Mês ainda sem dados: o período é salvo quando você gravar o primeiro número.'));
    const caixa = mk('label', 'x-ed-caixa', 'Caixa coletado no período (R$)');
    const ci = input('x-in', 'caixa', moneyIn(p.caixa_coletado), {inputmode: 'decimal', placeholder: '0,00'});
    caixa.append(ci);
    head.append(t, caixa);
    el.append(head);

    const dl = document.createElement('datalist');
    dl.id = 'mk6-canais';
    const canais = [...new Set(CANAIS_PADRAO.concat(linhasSalvas().map((r) => r.canal).filter(Boolean)))];
    canais.forEach((c) => dl.append(new Option(c)));
    el.append(dl);

    const table = mk('table', 'x-ed-table');
    const thr = table.createTHead().insertRow();
    ['Pré-vendas', 'Origem', 'Canal', ...INTS.map(([, nome]) => nome), 'Faturamento (R$)', 'Pitch inf.', ''].forEach((h) => { const th = document.createElement('th'); th.textContent = h; thr.append(th); });
    const tbody = table.createTBody();
    rows.slice().sort((a, b) => String(a.canal).localeCompare(String(b.canal)) || String(a.pre_vendas).localeCompare(String(b.pre_vendas)))
      .forEach((r) => addRow(tbody, r));
    if (!rows.length) addRow(tbody, {});
    el.append(table);

    const acts = mk('div', 'x-ed-actions');
    const bAdd = mk('button', 'x-btn x-btn-ghost', '+ Adicionar linha');
    const bSave = mk('button', 'x-btn x-btn-pri', 'Salvar alterações');
    const bUndo = mk('button', 'x-btn x-btn-ghost', 'Descartar alterações');
    const bDel = mk('button', 'x-btn x-btn-danger', 'Excluir este período');
    [bAdd, bSave, bUndo, bDel].forEach((b) => { b.type = 'button'; });
    const dirty = mk('span', 'x-dirty', 'Alterações não salvas');
    dirty.hidden = !st.dirty;
    acts.append(bAdd, bSave, bUndo, dirty, bDel);
    bDel.hidden = !!p.virtual;
    el.append(acts);
    const msg = mk('p', `x-msg ${st.msgTipo || 'x-info'}`, st.msg || '');
    msg.hidden = !st.msg;
    el.append(msg);

    const marcar = (ev) => {
      const tr = ev.target.closest('tr');
      if (tr) tr.classList.add('x-mod');
      if (ev.target === ci) ci.setAttribute('data-mod', '1');
      st.dirty = true;
      st.msg = '';
      dirty.hidden = false;
    };
    [table, ci].forEach((alvo) => { alvo.addEventListener('input', marcar); alvo.addEventListener('change', marcar); });
    bAdd.addEventListener('click', () => { const tr = addRow(tbody, {}); tr.classList.add('x-mod'); st.dirty = true; dirty.hidden = false; tr.querySelector('input').focus(); });
    bUndo.addEventListener('click', () => { st.dirty = false; dash.draw('editor'); });

    let confirmar = false;
    bDel.addEventListener('click', async () => {
      if (!confirmar) { confirmar = true; bDel.textContent = `Confirmar: excluir o período e ${rows.length} linha(s)`; return; }
      bDel.disabled = true;
      try {
        const db = await getDb();
        for (const r of rows) await db.doc(`${COL}/${r.id}`).delete();
        await db.doc(`${PER}/${p.periodo}`).delete();
        st.dirty = false;
        st.msg = 'Período excluído.';
        st.msgTipo = 'x-ok';
        dash.setParams({periodo: ''});
      } catch (e) {
        msg.hidden = false; msg.className = 'x-msg x-err'; msg.textContent = 'Não foi excluído. Só quem pode editar o painel consegue alterar os dados.';
        bDel.disabled = false;
      }
    });

    bSave.addEventListener('click', async () => {
      const erros = [];
      const ops = [];
      [...tbody.rows].forEach((tr, i) => {
        if (!tr.classList.contains('x-mod')) return;
        const id = tr.getAttribute('data-id');
        if (tr.getAttribute('data-del') === '1') { if (id) ops.push({del: true, id}); return; }
        const v = (k) => tr.querySelector(`[data-k="${k}"]`);
        const row = {
          periodo: p.periodo,
          pre_vendas: v('pre_vendas').value.trim(),
          origem: v('origem').value.trim(),
          canal: v('canal').value.trim() || v('origem').value.trim(),
          pitch_informado: v('pitch_informado').checked ? 'sim' : 'nao',
        };
        let vazio = !row.pre_vendas && !row.origem;
        INTS.forEach(([k, nome]) => {
          const n = parseNum(v(k).value);
          if (!Number.isInteger(n) || n < 0) erros.push(`Linha ${i + 1}: ${nome} precisa ser um número inteiro.`);
          if (n) vazio = false;
          row[k] = n;
        });
        const f = parseNum(v('faturamento').value);
        if (!(f >= 0)) erros.push(`Linha ${i + 1}: faturamento inválido.`);
        if (f) vazio = false;
        row.faturamento = Math.round(f * 100) / 100;
        if (vazio && !id) return;
        if (!row.pre_vendas || !row.origem) { erros.push(`Linha ${i + 1}: preencha pré-vendas e origem.`); return; }
        ops.push({id: id || novoId(p.periodo), row});
      });
      let caixaNova;
      if (ci.getAttribute('data-mod') === '1') {
        const txt = ci.value.trim();
        caixaNova = txt === '' ? null : parseNum(txt);
        if (txt !== '' && !(caixaNova >= 0)) erros.push('Caixa coletado inválido.');
      }
      msg.hidden = false;
      if (erros.length) { msg.className = 'x-msg x-err'; msg.textContent = erros.join(' '); return; }
      if (!ops.length && caixaNova === undefined) { msg.className = 'x-msg x-info'; msg.textContent = 'Nada para salvar.'; return; }
      bSave.disabled = true;
      msg.className = 'x-msg x-info';
      msg.textContent = 'Salvando…';
      try {
        const db = await getDb();
        if (p.virtual && caixaNova === undefined) {
          await db.doc(`${PER}/${p.periodo}`).set({periodo_inicio: p.periodo_inicio, periodo_fim: p.periodo_fim, caixa_coletado: null});
        }
        for (const op of ops) {
          if (op.del) await db.doc(`${COL}/${op.id}`).delete();
          else await db.doc(`${COL}/${op.id}`).set(op.row);
        }
        if (caixaNova !== undefined) {
          await db.doc(`${PER}/${p.periodo}`).set({
            periodo_inicio: p.periodo_inicio,
            periodo_fim: p.periodo_fim,
            caixa_coletado: caixaNova === null ? null : Math.round(caixaNova * 100) / 100,
          });
        }
        st.dirty = false;
        st.msg = `Salvo: ${ops.length} linha(s)${caixaNova !== undefined ? ' e o caixa coletado' : ''}. O painel já foi recalculado.`;
        st.msgTipo = 'x-ok';
        dash.draw('editor');
      } catch (e) {
        msg.className = 'x-msg x-err';
        msg.textContent = 'Não foi salvo. Só quem pode editar o painel consegue alterar os dados.';
        bSave.disabled = false;
      }
    });
  }

  dash.draw('editor', {
    mount: () => ({periodo: null, dirty: false, msg: '', msgTipo: ''}),
    update: (el, st) => {
      const {mk} = M();
      const ls = dash.data('linhas_salvas');
      const pa = dash.data('periodo_atual');
      if (ls.status !== 'ok' || pa.status !== 'ok') {
        if (!st.dirty) el.replaceChildren(mk('p', 'x-empty', ls.status === 'error' || pa.status === 'error' ? 'Falha ao carregar' : 'Carregando…'));
        return;
      }
      const p = pa.data[0];
      if (!p) {
        st.periodo = null;
        st.dirty = false;
        el.replaceChildren(mk('p', 'x-empty', st.msg || 'Nenhum período salvo ainda. Crie o primeiro em Novo período.'));
        st.msg = '';
        return;
      }
      if (st.dirty && st.periodo === p.periodo) return;
      st.periodo = p.periodo;
      st.dirty = false;
      construir(el, st, p, ls.data.filter((r) => r.periodo === p.periodo));
    },
  });

  // novo período (formulário fixo da página)
  const mostrar = (id) => {
    ['np-ok', 'np-erro-datas', 'np-erro-existe', 'np-erro-salvar'].forEach((k) => {
      document.querySelectorAll(`#${k}`).forEach((e) => { e.hidden = k !== id; });
    });
  };
  document.querySelectorAll('#np-criar').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const ini = document.querySelector('#np-inicio');
      const fim = document.querySelector('#np-fim');
      const cx = document.querySelector('#np-caixa');
      const cp = document.querySelector('#np-copiar');
      if (!ini || !fim) return;
      const valido = (e) => e.value && e.validity.valid && Number(e.value.slice(0, 4)) >= 2020;
      if (!valido(ini) || !valido(fim) || fim.value < ini.value) { mostrar('np-erro-datas'); return; }
      const id = `${ini.value}_${fim.value}`;
      if (periodosValidos().some((p) => p.id === id)) { mostrar('np-erro-existe'); return; }
      const caixaTxt = cx ? cx.value.trim() : '';
      const caixa = caixaTxt === '' ? null : parseNum(caixaTxt);
      if (caixaTxt !== '' && !(caixa >= 0)) { mostrar('np-erro-datas'); return; }
      const anteriores = periodosValidos().filter((p) => p.id !== id).sort((x, y) => String(y.periodo_fim).localeCompare(String(x.periodo_fim)) || String(y.periodo_inicio).localeCompare(String(x.periodo_inicio)));
      const modelo = cp && cp.checked && anteriores.length ? linhasSalvas().filter((r) => r.periodo === anteriores[0].id) : [];
      btn.disabled = true;
      try {
        const db = await getDb();
        await db.doc(`${PER}/${id}`).set({periodo_inicio: ini.value, periodo_fim: fim.value, caixa_coletado: caixa === null ? null : Math.round(caixa * 100) / 100});
        for (const r of modelo) {
          await db.doc(`${COL}/${novoId(id)}`).set({
            periodo: id, pre_vendas: r.pre_vendas, origem: r.origem, canal: r.canal || r.origem,
            leads: 0, agendamentos: 0, comparecimentos: 0, pitchs: 0, vendas: 0, faturamento: 0, pitch_informado: 'sim',
          });
        }
        mostrar('np-ok');
        ini.value = '';
        fim.value = '';
        if (cx) cx.value = '';
        window.mk6Funil = '';
        dash.setParams({periodo: id});
      } catch (e) {
        mostrar('np-erro-salvar');
      }
      btn.disabled = false;
    });
  });
})();
