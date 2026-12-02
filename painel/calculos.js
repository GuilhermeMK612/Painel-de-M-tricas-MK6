dash.calc('periodo_atual', {
  inputs: ['periodos'],
  title: 'Período selecionado',
  description: 'O período escolhido no seletor do topo ou nos botões de mês; sem escolha, o mais recente. Um mês ainda sem dados aparece vazio até o primeiro lançamento. Inclui o caixa coletado informado.',
  fn: (periodos) => {
    const escolhido = (dash.params() || {}).periodo || '';
    const lista = periodos
      .filter((p) => p.periodo_inicio && p.periodo_fim)
      .map((p) => ({
        periodo: p.id,
        periodo_inicio: String(p.periodo_inicio),
        periodo_fim: String(p.periodo_fim),
        caixa_coletado: p.caixa_coletado === null || p.caixa_coletado === undefined || p.caixa_coletado === '' ? null : Number(p.caixa_coletado),
      }))
      .sort((a, b) => b.periodo_fim.localeCompare(a.periodo_fim) || b.periodo_inicio.localeCompare(a.periodo_inicio));
    const achado = lista.find((x) => x.periodo === escolhido);
    if (achado) return [achado];
    const m = /^(\d{4}-\d{2}-\d{2})_(\d{4}-\d{2}-\d{2})$/.exec(escolhido);
    if (m && m[1] <= m[2]) return [{periodo: escolhido, periodo_inicio: m[1], periodo_fim: m[2], caixa_coletado: null, virtual: true}];
    return lista[0] ? [lista[0]] : [];
  },
});

dash.calc('base', {
  inputs: ['linhas_salvas', 'periodo_atual'],
  title: 'Linhas do período selecionado',
  description: 'As linhas salvas (pré-vendas × origem) que pertencem ao período escolhido no topo. As do canal Farmer ficam marcadas como fora do funil de agendamento.',
  fn: (linhas_salvas, periodo_atual) => {
    const p = periodo_atual[0];
    if (!p) return [];
    const n = (v) => Number(v) || 0;
    return linhas_salvas
      .filter((r) => r.periodo === p.periodo)
      .map((r) => ({
        id: r.id,
        pre_vendas: String(r.pre_vendas || '').trim(),
        origem: String(r.origem || '').trim(),
        canal: String(r.canal || r.origem || '').trim(),
        leads: n(r.leads), agendamentos: n(r.agendamentos), comparecimentos: n(r.comparecimentos),
        pitchs: n(r.pitchs), vendas: n(r.vendas), faturamento: n(r.faturamento),
        pitch_informado: r.pitch_informado === 'nao' ? 'nao' : 'sim',
        fora_funil: String(r.canal || r.origem || '').trim().toLowerCase() === 'farmer',
      }));
  },
});

dash.calc('historico', {
  inputs: ['linhas_salvas', 'periodos'],
  title: 'Evolução por período',
  description: 'Totais, taxas e caixa coletado de cada período salvo, do mais antigo ao mais recente. Vendas do Farmer entram no total, mas não nas taxas.',
  fn: (linhas_salvas, periodos) => {
    const n = (v) => Number(v) || 0;
    const div = (a, b) => (b ? a / b : null);
    const dm = (s) => `${String(s).slice(8, 10)}/${String(s).slice(5, 7)}`;
    const fora = (r) => String(r.canal || r.origem || '').trim().toLowerCase() === 'farmer';
    return periodos
      .filter((p) => p.periodo_inicio && p.periodo_fim)
      .map((p) => {
        const t = {leads: 0, agendamentos: 0, comparecimentos: 0, pitchs: 0, vendas: 0, faturamento: 0};
        let vendasFunil = 0;
        linhas_salvas.filter((r) => r.periodo === p.id).forEach((r) => {
          Object.keys(t).forEach((k) => { t[k] += n(r[k]); });
          if (!fora(r)) vendasFunil += n(r.vendas);
        });
        t.faturamento = Math.round(t.faturamento * 100) / 100;
        return {
          periodo: p.id,
          rotulo: `${dm(p.periodo_inicio)} a ${dm(p.periodo_fim)}`,
          periodo_inicio: String(p.periodo_inicio),
          periodo_fim: String(p.periodo_fim),
          ...t,
          caixa_coletado: p.caixa_coletado === null || p.caixa_coletado === undefined || p.caixa_coletado === '' ? null : n(p.caixa_coletado),
          tx_agend: div(t.agendamentos, t.leads),
          tx_comparec: div(t.comparecimentos, t.agendamentos),
          tx_conv: div(vendasFunil, t.comparecimentos),
          conv_global: div(vendasFunil, t.leads),
        };
      })
      .sort((a, b) => a.periodo_fim.localeCompare(b.periodo_fim) || a.periodo_inicio.localeCompare(b.periodo_inicio));
  },
});

dash.calc('totais', {
  inputs: ['base'],
  title: 'Totais e taxas da operação',
  description: 'Soma de todas as linhas do período e as taxas de passagem do funil. Vendas do Farmer entram no total, mas não nas taxas.',
  fn: (base) => {
    const n = (v) => Number(v) || 0;
    const div = (a, b) => (b ? a / b : null);
    const t = {leads: 0, agendamentos: 0, comparecimentos: 0, pitchs: 0, vendas: 0, faturamento: 0};
    let vendasFunil = 0;
    base.forEach((r) => {
      Object.keys(t).forEach((k) => { t[k] += n(r[k]); });
      if (!r.fora_funil) vendasFunil += n(r.vendas);
    });
    t.faturamento = Math.round(t.faturamento * 100) / 100;
    return [{
      ...t,
      vendas_funil: vendasFunil,
      tx_agend: div(t.agendamentos, t.leads),
      tx_comparec: div(t.comparecimentos, t.agendamentos),
      tx_pitch: div(t.pitchs, t.comparecimentos),
      tx_fech: div(vendasFunil, t.pitchs),
      tx_conv: div(vendasFunil, t.comparecimentos),
      conv_global: div(vendasFunil, t.leads),
      ticket: div(t.faturamento, t.vendas),
      fat_por_lead: div(t.faturamento, t.leads),
      sem_pitch: Math.max(0, t.comparecimentos - t.pitchs),
      faltas: Math.max(0, t.agendamentos - t.comparecimentos),
    }];
  },
});

dash.calc('por_canal', {
  inputs: ['base'],
  title: 'Métricas por canal',
  description: 'Linhas somadas por canal (origem do lead), com as taxas de cada funil. O Farmer não tem taxas, por estar fora do funil de agendamento.',
  fn: (base) => {
    const n = (v) => Number(v) || 0;
    const div = (a, b) => (b ? a / b : null);
    const campos = ['leads', 'agendamentos', 'comparecimentos', 'pitchs', 'vendas', 'faturamento'];
    const grupos = new Map();
    let fatTotal = 0;
    base.forEach((r) => {
      if (!grupos.has(r.canal)) grupos.set(r.canal, {canal: r.canal, leads: 0, agendamentos: 0, comparecimentos: 0, pitchs: 0, vendas: 0, faturamento: 0, vendas_funil: 0});
      const g = grupos.get(r.canal);
      campos.forEach((k) => { g[k] += n(r[k]); });
      if (!r.fora_funil) g.vendas_funil += n(r.vendas);
      fatTotal += n(r.faturamento);
    });
    return [...grupos.values()].map((g) => {
      const fat = Math.round(g.faturamento * 100) / 100;
      return {
        ...g,
        faturamento: fat,
        tx_agend: div(g.agendamentos, g.leads),
        tx_comparec: div(g.comparecimentos, g.agendamentos),
        tx_pitch: div(g.pitchs, g.comparecimentos),
        tx_fech: div(g.vendas_funil, g.pitchs),
        tx_conv: div(g.vendas_funil, g.comparecimentos),
        fat_por_lead: div(fat, g.leads),
        part_fat: div(fat, fatTotal),
        faltas: Math.max(0, g.agendamentos - g.comparecimentos),
        sem_pitch: Math.max(0, g.comparecimentos - g.pitchs),
      };
    }).sort((a, b) => b.faturamento - a.faturamento || b.leads - a.leads);
  },
});

dash.calc('linhas', {
  inputs: ['base'],
  title: 'Métricas por pré-vendas e origem',
  description: 'Cada linha do período com as taxas individuais e a participação no faturamento do canal e do total. Linhas do Farmer ficam sem taxas.',
  fn: (base) => {
    const n = (v) => Number(v) || 0;
    const div = (a, b) => (b ? a / b : null);
    const fatCanal = {};
    let fatTotal = 0;
    base.forEach((r) => { fatCanal[r.canal] = (fatCanal[r.canal] || 0) + n(r.faturamento); fatTotal += n(r.faturamento); });
    return base.map((r) => {
      const v = {
        pre_vendas: r.pre_vendas, origem: r.origem, canal: r.canal, pitch_informado: r.pitch_informado, fora_funil: r.fora_funil,
        leads: n(r.leads), agendamentos: n(r.agendamentos), comparecimentos: n(r.comparecimentos),
        pitchs: n(r.pitchs), vendas: n(r.vendas), faturamento: n(r.faturamento),
      };
      const taxa = (a, b) => (r.fora_funil ? null : div(a, b));
      return {
        ...v,
        tx_agend: taxa(v.agendamentos, v.leads),
        tx_comparec: taxa(v.comparecimentos, v.agendamentos),
        tx_pitch: taxa(v.pitchs, v.comparecimentos),
        tx_fech: taxa(v.vendas, v.pitchs),
        tx_conv: taxa(v.vendas, v.comparecimentos),
        fat_por_lead: taxa(v.faturamento, v.leads),
        part_fat_canal: div(v.faturamento, fatCanal[r.canal]),
        part_fat_total: div(v.faturamento, fatTotal),
      };
    });
  },
});

dash.calc('por_sdr', {
  inputs: ['base'],
  title: 'Métricas por pré-vendas (todos os canais)',
  description: 'Linhas somadas por pré-vendas, com as taxas e a participação no faturamento total. Vendas do Farmer entram no total, mas não nas taxas.',
  fn: (base) => {
    const n = (v) => Number(v) || 0;
    const div = (a, b) => (b ? a / b : null);
    const campos = ['leads', 'agendamentos', 'comparecimentos', 'pitchs', 'vendas', 'faturamento'];
    const grupos = new Map();
    let fatTotal = 0;
    base.forEach((r) => {
      if (!grupos.has(r.pre_vendas)) grupos.set(r.pre_vendas, {pre_vendas: r.pre_vendas, canais: [], leads: 0, agendamentos: 0, comparecimentos: 0, pitchs: 0, vendas: 0, faturamento: 0, vendas_funil: 0});
      const g = grupos.get(r.pre_vendas);
      if (!g.canais.includes(r.canal)) g.canais.push(r.canal);
      campos.forEach((k) => { g[k] += n(r[k]); });
      if (!r.fora_funil) g.vendas_funil += n(r.vendas);
      fatTotal += n(r.faturamento);
    });
    return [...grupos.values()].map((g) => {
      const fat = Math.round(g.faturamento * 100) / 100;
      return {
        ...g,
        canais: g.canais.join(', '),
        faturamento: fat,
        tx_agend: div(g.agendamentos, g.leads),
        tx_comparec: div(g.comparecimentos, g.agendamentos),
        tx_pitch: div(g.pitchs, g.comparecimentos),
        tx_conv: div(g.vendas_funil, g.comparecimentos),
        part_fat: div(fat, fatTotal),
        sem_pitch: Math.max(0, g.comparecimentos - g.pitchs),
      };
    }).sort((a, b) => b.faturamento - a.faturamento);
  },
});

dash.calc('geral_periodos', {
  inputs: ['periodos', 'periodo_atual'],
  title: 'Períodos da visão geral por pré-vendas',
  description: 'Sem datas no filtro, o período escolhido no topo. Com datas, os períodos salvos que cabem inteiros entre elas; um período que fica dentro de outro também escolhido não é somado de novo.',
  fn: (periodos, periodo_atual) => {
    const prm = dash.params() || {};
    const ini = String(prm.geral_inicio || '');
    const fim = String(prm.geral_fim || '');
    if (!ini || !fim) {
      const a = periodo_atual[0];
      return a ? [{periodo: a.periodo, periodo_inicio: a.periodo_inicio, periodo_fim: a.periodo_fim, modo: 'topo', situacao: 'usado', sobreposto: false}] : [];
    }
    const lista = periodos
      .filter((p) => p.periodo_inicio && p.periodo_fim)
      .map((p) => ({periodo: p.id, periodo_inicio: String(p.periodo_inicio), periodo_fim: String(p.periodo_fim)}))
      .sort((a, b) => a.periodo_inicio.localeCompare(b.periodo_inicio) || a.periodo_fim.localeCompare(b.periodo_fim));
    const dentro = lista.filter((p) => p.periodo_inicio >= ini && p.periodo_fim <= fim);
    const contem = (a, b) => a !== b && a.periodo_inicio <= b.periodo_inicio && a.periodo_fim >= b.periodo_fim;
    const usados = dentro.filter((p) => !dentro.some((o) => contem(o, p)));
    const cruza = (a, b) => a !== b && a.periodo_inicio <= b.periodo_fim && b.periodo_inicio <= a.periodo_fim;
    return lista.map((p) => {
      let situacao = 'fora';
      if (usados.includes(p)) situacao = 'usado';
      else if (dentro.includes(p)) situacao = 'contido';
      else if (p.periodo_inicio <= fim && p.periodo_fim >= ini) situacao = 'fora_parcial';
      return {...p, modo: 'filtro', situacao, sobreposto: situacao === 'usado' && usados.some((o) => cruza(o, p))};
    });
  },
});

dash.calc('geral_sdr', {
  inputs: ['linhas_salvas', 'geral_periodos'],
  title: 'Visão geral por pré-vendas (período mostrado)',
  description: 'Linhas dos períodos mostrados na visão geral, somadas por pré-vendas, com as taxas de cada um. Vendas do Farmer entram no total, mas não nas taxas.',
  fn: (linhas_salvas, geral_periodos) => {
    const n = (v) => Number(v) || 0;
    const div = (a, b) => (b ? a / b : null);
    const fora = (r) => String(r.canal || r.origem || '').trim().toLowerCase() === 'farmer';
    const usados = new Set(geral_periodos.filter((p) => p.situacao === 'usado').map((p) => p.periodo));
    const campos = ['leads', 'agendamentos', 'comparecimentos', 'pitchs', 'vendas', 'faturamento'];
    const grupos = new Map();
    linhas_salvas.filter((r) => usados.has(r.periodo)).forEach((r) => {
      const nome = String(r.pre_vendas || '').trim();
      if (!grupos.has(nome)) grupos.set(nome, {pre_vendas: nome, leads: 0, agendamentos: 0, comparecimentos: 0, pitchs: 0, vendas: 0, faturamento: 0, vendas_funil: 0});
      const g = grupos.get(nome);
      campos.forEach((k) => { g[k] += n(r[k]); });
      if (!fora(r)) g.vendas_funil += n(r.vendas);
    });
    return [...grupos.values()].map((g) => ({
      ...g,
      faturamento: Math.round(g.faturamento * 100) / 100,
      tx_agend: div(g.agendamentos, g.leads),
      tx_comparec: div(g.comparecimentos, g.agendamentos),
      tx_pitch: div(g.pitchs, g.comparecimentos),
      tx_conv: div(g.vendas_funil, g.comparecimentos),
    })).sort((a, b) => b.faturamento - a.faturamento || b.vendas - a.vendas || b.leads - a.leads);
  },
});

dash.calc('geral_totais', {
  inputs: ['geral_sdr'],
  title: 'Total da visão geral por pré-vendas',
  description: 'Soma de todos os pré-vendas no período mostrado na visão geral, com as taxas da operação nesse período. Vendas do Farmer entram no total, mas não nas taxas.',
  fn: (geral_sdr) => {
    const div = (a, b) => (b ? a / b : null);
    const t = {leads: 0, agendamentos: 0, comparecimentos: 0, pitchs: 0, vendas: 0, faturamento: 0, vendas_funil: 0};
    geral_sdr.forEach((r) => { Object.keys(t).forEach((k) => { t[k] += Number(r[k]) || 0; }); });
    t.faturamento = Math.round(t.faturamento * 100) / 100;
    return [{
      ...t,
      tx_agend: div(t.agendamentos, t.leads),
      tx_comparec: div(t.comparecimentos, t.agendamentos),
      tx_pitch: div(t.pitchs, t.comparecimentos),
      tx_conv: div(t.vendas_funil, t.comparecimentos),
    }];
  },
});

dash.calc('ranking_sdr', {
  inputs: ['linhas_salvas', 'base'],
  title: 'Ranking de SDRs (pitchs e recebimento)',
  description: 'Todos os pré-vendas que já aparecem nos lançamentos, com pitchs, vendas e recebimento do período escolhido. Quem não lançou nada no período aparece com zero.',
  fn: (linhas_salvas, base) => {
    const n = (v) => Number(v) || 0;
    const g = new Map();
    const novo = (nome) => ({pre_vendas: nome, pitchs: 0, vendas: 0, faturamento: 0});
    linhas_salvas.forEach((r) => { const nome = String(r.pre_vendas || '').trim(); if (nome && !g.has(nome)) g.set(nome, novo(nome)); });
    base.forEach((r) => {
      if (!r.pre_vendas) return;
      if (!g.has(r.pre_vendas)) g.set(r.pre_vendas, novo(r.pre_vendas));
      const x = g.get(r.pre_vendas);
      x.pitchs += n(r.pitchs);
      x.vendas += n(r.vendas);
      x.faturamento += n(r.faturamento);
    });
    return [...g.values()]
      .map((x) => ({...x, faturamento: Math.round(x.faturamento * 100) / 100}))
      .sort((a, b) => a.pre_vendas.localeCompare(b.pre_vendas));
  },
});

dash.calc('sdr_funil', {
  inputs: ['sdr_base'],
  title: 'Métricas de cada pré-vendas por funil',
  description: 'Linhas do período mostrado na seção 05 somadas por pré-vendas e canal (funil), com as taxas de cada funil e a participação no faturamento do próprio pré-vendas. O Farmer não tem taxas, por estar fora do funil de agendamento.',
  fn: (base) => {
    const n = (v) => Number(v) || 0;
    const div = (a, b) => (b ? a / b : null);
    const campos = ['leads', 'agendamentos', 'comparecimentos', 'pitchs', 'vendas', 'faturamento'];
    const grupos = new Map();
    const fatSdr = {};
    base.forEach((r) => {
      if (!r.pre_vendas) return;
      const chave = `${r.pre_vendas}\u0000${r.canal}`;
      if (!grupos.has(chave)) grupos.set(chave, {pre_vendas: r.pre_vendas, canal: r.canal, fora_funil: r.fora_funil, pitch_informado: 'sim', leads: 0, agendamentos: 0, comparecimentos: 0, pitchs: 0, vendas: 0, faturamento: 0});
      const g = grupos.get(chave);
      campos.forEach((k) => { g[k] += n(r[k]); });
      if (r.pitch_informado === 'nao') g.pitch_informado = 'nao';
      fatSdr[r.pre_vendas] = (fatSdr[r.pre_vendas] || 0) + n(r.faturamento);
    });
    return [...grupos.values()].map((g) => {
      const fat = Math.round(g.faturamento * 100) / 100;
      const taxa = (a, b) => (g.fora_funil ? null : div(a, b));
      return {
        ...g,
        faturamento: fat,
        tx_agend: taxa(g.agendamentos, g.leads),
        tx_comparec: taxa(g.comparecimentos, g.agendamentos),
        tx_pitch: taxa(g.pitchs, g.comparecimentos),
        tx_fech: taxa(g.vendas, g.pitchs),
        tx_conv: taxa(g.vendas, g.comparecimentos),
        part_fat_sdr: div(fat, fatSdr[g.pre_vendas]),
      };
    }).sort((a, b) => a.pre_vendas.localeCompare(b.pre_vendas) || b.faturamento - a.faturamento || b.leads - a.leads);
  },
});

// filtros de período das seções 03 (pré-vendas por funil) e 05 (pré-vendas individual):
// mesmo comportamento do filtro da visão geral (seção 04), cada um com as suas datas
const mk6PeriodosDoFiltro = (chIni, chFim) => (periodos, periodo_atual) => {
  const prm = dash.params() || {};
  const ini = String(prm[chIni] || '');
  const fim = String(prm[chFim] || '');
  if (!ini || !fim) {
    const a = periodo_atual[0];
    return a ? [{periodo: a.periodo, periodo_inicio: a.periodo_inicio, periodo_fim: a.periodo_fim, modo: 'topo', situacao: 'usado', sobreposto: false}] : [];
  }
  const lista = periodos
    .filter((p) => p.periodo_inicio && p.periodo_fim)
    .map((p) => ({periodo: p.id, periodo_inicio: String(p.periodo_inicio), periodo_fim: String(p.periodo_fim)}))
    .sort((a, b) => a.periodo_inicio.localeCompare(b.periodo_inicio) || a.periodo_fim.localeCompare(b.periodo_fim));
  const dentro = lista.filter((p) => p.periodo_inicio >= ini && p.periodo_fim <= fim);
  const contem = (a, b) => a !== b && a.periodo_inicio <= b.periodo_inicio && a.periodo_fim >= b.periodo_fim;
  const usados = dentro.filter((p) => !dentro.some((o) => contem(o, p)));
  const cruza = (a, b) => a !== b && a.periodo_inicio <= b.periodo_fim && b.periodo_inicio <= a.periodo_fim;
  return lista.map((p) => {
    let situacao = 'fora';
    if (usados.includes(p)) situacao = 'usado';
    else if (dentro.includes(p)) situacao = 'contido';
    else if (p.periodo_inicio <= fim && p.periodo_fim >= ini) situacao = 'fora_parcial';
    return {...p, modo: 'filtro', situacao, sobreposto: situacao === 'usado' && usados.some((o) => cruza(o, p))};
  });
};

const mk6BaseDosPeriodos = (linhas_salvas, lista_periodos) => {
  const n = (v) => Number(v) || 0;
  const usados = new Set(lista_periodos.filter((p) => p.situacao === 'usado').map((p) => p.periodo));
  const campos = ['leads', 'agendamentos', 'comparecimentos', 'pitchs', 'vendas', 'faturamento'];
  const grupos = new Map();
  linhas_salvas.filter((r) => usados.has(r.periodo)).forEach((r) => {
    const pre = String(r.pre_vendas || '').trim();
    const origem = String(r.origem || '').trim();
    const canal = String(r.canal || r.origem || '').trim();
    const chave = `${pre}\u0000${origem}\u0000${canal}`;
    if (!grupos.has(chave)) grupos.set(chave, {id: chave, pre_vendas: pre, origem, canal, leads: 0, agendamentos: 0, comparecimentos: 0, pitchs: 0, vendas: 0, faturamento: 0, pitch_informado: 'sim', fora_funil: canal.toLowerCase() === 'farmer'});
    const g = grupos.get(chave);
    campos.forEach((k) => { g[k] += n(r[k]); });
    if (r.pitch_informado === 'nao') g.pitch_informado = 'nao';
  });
  return [...grupos.values()].map((g) => ({...g, faturamento: Math.round(g.faturamento * 100) / 100}));
};

const mk6Totais = (base) => {
  const n = (v) => Number(v) || 0;
  const div = (a, b) => (b ? a / b : null);
  const t = {leads: 0, agendamentos: 0, comparecimentos: 0, pitchs: 0, vendas: 0, faturamento: 0};
  let vendasFunil = 0;
  base.forEach((r) => {
    Object.keys(t).forEach((k) => { t[k] += n(r[k]); });
    if (!r.fora_funil) vendasFunil += n(r.vendas);
  });
  t.faturamento = Math.round(t.faturamento * 100) / 100;
  return [{
    ...t,
    vendas_funil: vendasFunil,
    tx_agend: div(t.agendamentos, t.leads),
    tx_comparec: div(t.comparecimentos, t.agendamentos),
    tx_pitch: div(t.pitchs, t.comparecimentos),
    tx_fech: div(vendasFunil, t.pitchs),
    tx_conv: div(vendasFunil, t.comparecimentos),
  }];
};

const mk6PorCanal = (base) => {
  const n = (v) => Number(v) || 0;
  const div = (a, b) => (b ? a / b : null);
  const campos = ['leads', 'agendamentos', 'comparecimentos', 'pitchs', 'vendas', 'faturamento'];
  const grupos = new Map();
  base.forEach((r) => {
    if (!grupos.has(r.canal)) grupos.set(r.canal, {canal: r.canal, leads: 0, agendamentos: 0, comparecimentos: 0, pitchs: 0, vendas: 0, faturamento: 0, vendas_funil: 0});
    const g = grupos.get(r.canal);
    campos.forEach((k) => { g[k] += n(r[k]); });
    if (!r.fora_funil) g.vendas_funil += n(r.vendas);
  });
  return [...grupos.values()].map((g) => ({
    ...g,
    faturamento: Math.round(g.faturamento * 100) / 100,
    tx_agend: div(g.agendamentos, g.leads),
    tx_comparec: div(g.comparecimentos, g.agendamentos),
    tx_pitch: div(g.pitchs, g.comparecimentos),
    tx_fech: div(g.vendas_funil, g.pitchs),
    tx_conv: div(g.vendas_funil, g.comparecimentos),
  })).sort((a, b) => b.faturamento - a.faturamento || b.leads - a.leads);
};

dash.calc('funil_periodos', {
  inputs: ['periodos', 'periodo_atual'],
  title: 'Períodos da seção 03 (pré-vendas por funil)',
  description: 'Sem datas no filtro da seção 03, o período escolhido no topo. Com datas, os períodos salvos que cabem inteiros entre elas; um período que fica dentro de outro também escolhido não é somado de novo.',
  fn: mk6PeriodosDoFiltro('funil_inicio', 'funil_fim'),
});
dash.calc('funil_base', {
  inputs: ['linhas_salvas', 'funil_periodos'],
  title: 'Linhas da seção 03 (período mostrado)',
  description: 'As linhas salvas dos períodos mostrados na seção 03, somadas por pré-vendas e origem. As do canal Farmer ficam marcadas como fora do funil de agendamento.',
  fn: mk6BaseDosPeriodos,
});
dash.calc('funil_totais', {
  inputs: ['funil_base'],
  title: 'Totais da seção 03 (período mostrado)',
  description: 'Soma das linhas do período mostrado na seção 03 e as taxas de passagem do funil. Vendas do Farmer entram no total, mas não nas taxas.',
  fn: mk6Totais,
});
dash.calc('funil_por_canal', {
  inputs: ['funil_base'],
  title: 'Métricas por canal da seção 03 (período mostrado)',
  description: 'Linhas do período mostrado na seção 03 somadas por canal, com as taxas de cada funil. Vendas do Farmer entram no total, mas não nas taxas.',
  fn: mk6PorCanal,
});
dash.calc('funil_linhas', {
  inputs: ['funil_base'],
  title: 'Métricas por pré-vendas e origem da seção 03 (período mostrado)',
  description: 'Cada pré-vendas × origem do período mostrado na seção 03, com as taxas individuais e a participação no faturamento do canal e do total. Linhas do Farmer ficam sem taxas.',
  fn: (base) => {
    const n = (v) => Number(v) || 0;
    const div = (a, b) => (b ? a / b : null);
    const fatCanal = {};
    let fatTotal = 0;
    base.forEach((r) => { fatCanal[r.canal] = (fatCanal[r.canal] || 0) + n(r.faturamento); fatTotal += n(r.faturamento); });
    return base.map((r) => {
      const v = {
        pre_vendas: r.pre_vendas, origem: r.origem, canal: r.canal, pitch_informado: r.pitch_informado, fora_funil: r.fora_funil,
        leads: n(r.leads), agendamentos: n(r.agendamentos), comparecimentos: n(r.comparecimentos),
        pitchs: n(r.pitchs), vendas: n(r.vendas), faturamento: n(r.faturamento),
      };
      const taxa = (a, b) => (r.fora_funil ? null : div(a, b));
      return {
        ...v,
        tx_agend: taxa(v.agendamentos, v.leads),
        tx_comparec: taxa(v.comparecimentos, v.agendamentos),
        tx_pitch: taxa(v.pitchs, v.comparecimentos),
        tx_fech: taxa(v.vendas, v.pitchs),
        tx_conv: taxa(v.vendas, v.comparecimentos),
        fat_por_lead: taxa(v.faturamento, v.leads),
        part_fat_canal: div(v.faturamento, fatCanal[r.canal]),
        part_fat_total: div(v.faturamento, fatTotal),
      };
    });
  },
});

dash.calc('sdr_periodos', {
  inputs: ['periodos', 'periodo_atual'],
  title: 'Períodos da seção 05 (pré-vendas individual)',
  description: 'Sem datas no filtro da seção 05, o período escolhido no topo. Com datas, os períodos salvos que cabem inteiros entre elas; um período que fica dentro de outro também escolhido não é somado de novo.',
  fn: mk6PeriodosDoFiltro('sdr_inicio', 'sdr_fim'),
});
dash.calc('sdr_base', {
  inputs: ['linhas_salvas', 'sdr_periodos'],
  title: 'Linhas da seção 05 (período mostrado)',
  description: 'As linhas salvas dos períodos mostrados na seção 05, somadas por pré-vendas e origem. As do canal Farmer ficam marcadas como fora do funil de agendamento.',
  fn: mk6BaseDosPeriodos,
});
dash.calc('sdr_por_canal', {
  inputs: ['sdr_base'],
  title: 'Média de cada funil na seção 05 (período mostrado)',
  description: 'Linhas do período mostrado na seção 05 somadas por canal, usadas para comparar as taxas de cada pré-vendas com a média do funil.',
  fn: mk6PorCanal,
});
