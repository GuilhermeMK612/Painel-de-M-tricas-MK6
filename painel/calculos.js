// Pitch só é medido desde o uso do CRM: período com todas as linhas "nao" aparece sem número, nunca como zero.
const mk6PitchVazio = (linhas) => linhas.length > 0 && linhas.every((r) => r.pitch_informado === 'nao' && !r.pitch_parcial);
const mk6PitchSaida = (base, saida) => {
  const nada = mk6PitchVazio(base);
  if (!nada && !base.some((r) => r.pitch_parcial)) return saida;
  return saida.map((r) => {
    const x = {...r, pitch_parcial: true};
    ['tx_pitch', 'tx_fech', 'sem_pitch', ...(nada ? ['pitchs'] : [])].forEach((k) => { if (k in x) x[k] = null; });
    return x;
  });
};
const mk6PitchParcial = (linhas, usados) => {
  const vazios = [...usados].map((id) => linhas.filter((r) => r.periodo === id)).filter((l) => l.length).map(mk6PitchVazio);
  return vazios.includes(true) && vazios.includes(false);
};
const mk6CalcPitch = (id, def, i = 0) => dash.calc(id, {...def, fn: (...args) => mk6PitchSaida(args[i], def.fn(...args))});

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

mk6CalcPitch('totais', {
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

mk6CalcPitch('por_canal', {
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

mk6CalcPitch('linhas', {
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

mk6CalcPitch('por_sdr', {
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
    const doPeriodo = linhas_salvas.filter((r) => usados.has(r.periodo)).map((r) => (mk6PitchParcial(linhas_salvas, usados) ? {...r, pitch_parcial: true} : r));
    return mk6PitchSaida(doPeriodo, [...grupos.values()].map((g) => ({
      ...g,
      faturamento: Math.round(g.faturamento * 100) / 100,
      tx_agend: div(g.agendamentos, g.leads),
      tx_comparec: div(g.comparecimentos, g.agendamentos),
      tx_pitch: div(g.pitchs, g.comparecimentos),
      tx_conv: div(g.vendas_funil, g.comparecimentos),
    }))).sort((a, b) => b.faturamento - a.faturamento || b.vendas - a.vendas || b.leads - a.leads);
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
    const semPitch = geral_sdr.length > 0 && geral_sdr.every((r) => r.pitchs === null);
    return [{
      ...t,
      pitchs: semPitch ? null : t.pitchs,
      tx_agend: div(t.agendamentos, t.leads),
      tx_comparec: div(t.comparecimentos, t.agendamentos),
      tx_pitch: geral_sdr.some((r) => r.pitch_parcial) ? null : div(t.pitchs, t.comparecimentos),
      tx_conv: div(t.vendas_funil, t.comparecimentos),
    }];
  },
});

dash.calc('ranking_sdr', {
  inputs: ['linhas_salvas', 'base', 'periodo_atual'],
  title: 'Ranking de SDRs (pitchs e recebimento)',
  description: 'Os pré-vendas com lançamentos no período escolhido (ou no último período salvo, se ele ainda estiver vazio), com pitchs, vendas e recebimento.',
  fn: (linhas_salvas, base, periodo_atual) => {
    const n = (v) => Number(v) || 0;
    const g = new Map();
    const novo = (nome) => ({pre_vendas: nome, pitchs: 0, vendas: 0, faturamento: 0});
    const ultimo = base.length ? '' : linhas_salvas.map((r) => String(r.periodo || '')).sort().pop();
    linhas_salvas.filter((r) => r.periodo === ultimo).forEach((r) => { const nome = String(r.pre_vendas || '').trim(); if (nome && !g.has(nome)) g.set(nome, novo(nome)); });
    base.forEach((r) => {
      if (!r.pre_vendas) return;
      if (!g.has(r.pre_vendas)) g.set(r.pre_vendas, novo(r.pre_vendas));
      const x = g.get(r.pre_vendas);
      x.pitchs += n(r.pitchs);
      x.vendas += n(r.vendas);
      x.faturamento += n(r.faturamento);
    });
    // A Live do Instagram foi informada à parte dos lançamentos do CRM.
    const periodo = periodo_atual[0];
    if (periodo && periodo.periodo_inicio <= '2026-12-01' && periodo.periodo_fim >= '2026-12-06' && !base.some((r) => r.canal === 'Live do Instagram')) {
      const nome = 'João Sávio';
      if (!g.has(nome)) g.set(nome, novo(nome));
      g.get(nome).pitchs += 2;
    }
    return [...g.values()]
      .map((x) => ({...x, pitchs: mk6PitchVazio(base) ? null : x.pitchs, faturamento: Math.round(x.faturamento * 100) / 100}))
      .sort((a, b) => a.pre_vendas.localeCompare(b.pre_vendas));
  },
});

mk6CalcPitch('sdr_funil', {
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
  const parcial = mk6PitchParcial(linhas_salvas, usados);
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
  return [...grupos.values()].map((g) => ({...g, ...(parcial ? {pitch_parcial: true} : {}), faturamento: Math.round(g.faturamento * 100) / 100}));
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
mk6CalcPitch('funil_totais', {
  inputs: ['funil_base'],
  title: 'Totais da seção 03 (período mostrado)',
  description: 'Soma das linhas do período mostrado na seção 03 e as taxas de passagem do funil. Vendas do Farmer entram no total, mas não nas taxas.',
  fn: mk6Totais,
});
mk6CalcPitch('funil_por_canal', {
  inputs: ['funil_base'],
  title: 'Métricas por canal da seção 03 (período mostrado)',
  description: 'Linhas do período mostrado na seção 03 somadas por canal, com as taxas de cada funil. Vendas do Farmer entram no total, mas não nas taxas.',
  fn: mk6PorCanal,
});
mk6CalcPitch('funil_linhas', {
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
mk6CalcPitch('sdr_por_canal', {
  inputs: ['sdr_base'],
  title: 'Média de cada funil na seção 05 (período mostrado)',
  description: 'Linhas do período mostrado na seção 05 somadas por canal, usadas para comparar as taxas de cada pré-vendas com a média do funil.',
  fn: mk6PorCanal,
});

// ===== dados diários (dados/diario.json), metas (dados/metas.json) e comparação =====
const mk6Num = (v) => Number(v) || 0;
const mk6CamposDia = ['leads', 'agendamentos', 'comparecimentos', 'pitchs', 'vendas', 'faturamento', 'no_shows', 'reagendamentos', 'desmarcadas'];
const mk6SomaVazia = () => Object.fromEntries(mk6CamposDia.map((k) => [k, 0]));
const mk6DiaMais = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const mk6DiasEntre = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);
const mk6DiasUteis = (ini, fim) => {
  if (!ini || !fim || fim < ini) return 0;
  let n = 0;
  for (let d = ini; d <= fim; d = mk6DiaMais(d, 1)) { const w = new Date(`${d}T12:00:00Z`).getUTCDay(); if (w !== 0 && w !== 6) n += 1; }
  return n;
};
const mk6DiarioNosPeriodos = (diario, lista_periodos) => {
  const usados = lista_periodos.filter((p) => p.situacao === 'usado');
  return diario.filter((r) => usados.some((p) => r.data >= p.periodo_inicio && r.data <= p.periodo_fim));
};
const mk6DiarioPorSdr = (linhas) => {
  const g = new Map();
  linhas.forEach((r) => {
    const nome = String(r.pre_vendas || '').trim();
    if (!g.has(nome)) g.set(nome, {pre_vendas: nome, dias: 0, ...mk6SomaVazia()});
    const x = g.get(nome);
    x.dias += 1;
    mk6CamposDia.forEach((k) => { x[k] += mk6Num(r[k]); });
  });
  return [...g.values()].map((x) => ({
    ...x,
    faturamento: Math.round(x.faturamento * 100) / 100,
    tx_noshow: (x.no_shows + x.comparecimentos) ? x.no_shows / (x.no_shows + x.comparecimentos) : null,
  }));
};

dash.calc('diario_periodo', {
  inputs: ['diario', 'periodo_atual'],
  title: 'Números dia a dia do período',
  description: 'Soma de todos os pré-vendas em cada dia do período escolhido no topo, do primeiro dia até o último dia com dados do CRM.',
  fn: (diario, periodo_atual) => {
    const p = periodo_atual[0];
    if (!p) return [];
    const dentro = diario.filter((r) => r.data >= p.periodo_inicio && r.data <= p.periodo_fim);
    if (!dentro.length) return [];
    const ultima = dentro.reduce((m, r) => (r.data > m ? r.data : m), p.periodo_inicio);
    const porDia = new Map();
    for (let d = p.periodo_inicio; d <= ultima; d = mk6DiaMais(d, 1)) porDia.set(d, {data: d, ...mk6SomaVazia()});
    dentro.forEach((r) => { const x = porDia.get(r.data); if (x) mk6CamposDia.forEach((k) => { x[k] += mk6Num(r[k]); }); });
    return [...porDia.values()].map((x) => ({...x, faturamento: Math.round(x.faturamento * 100) / 100}));
  },
});

dash.calc('comparativo', {
  inputs: ['diario', 'periodo_atual'],
  title: 'Comparação com o mês anterior no mesmo ponto',
  description: 'Soma dos dias do período escolhido até o último dia com dados, comparada com os mesmos dias do mês anterior. As duas pontas vêm dos dados diários do CRM.',
  fn: (diario, periodo_atual) => {
    const p = periodo_atual[0];
    if (!p) return [];
    const dentro = diario.filter((r) => r.data >= p.periodo_inicio && r.data <= p.periodo_fim);
    if (!dentro.length) return [];
    const ultima = dentro.reduce((m, r) => (r.data > m ? r.data : m), p.periodo_inicio);
    const n = mk6DiasEntre(p.periodo_inicio, ultima);
    const ini = new Date(`${p.periodo_inicio}T12:00:00Z`);
    const antIni = new Date(Date.UTC(ini.getUTCFullYear(), ini.getUTCMonth() - 1, ini.getUTCDate(), 12)).toISOString().slice(0, 10);
    const fimMesAnt = mk6DiaMais(p.periodo_inicio, -1);
    let antFim = mk6DiaMais(antIni, n);
    if (antFim > fimMesAnt) antFim = fimMesAnt;
    const soma = (de, ate) => {
      const s = mk6SomaVazia();
      let tem = false;
      diario.forEach((r) => { if (r.data >= de && r.data <= ate) { tem = true; mk6CamposDia.forEach((k) => { s[k] += mk6Num(r[k]); }); } });
      return tem ? s : null;
    };
    const a = soma(p.periodo_inicio, ultima);
    const b = soma(antIni, antFim);
    const dm = (s) => `${s.slice(8, 10)}/${s.slice(5, 7)}`;
    const faixa = (x, y) => (x === y ? dm(x) : x.slice(0, 7) === y.slice(0, 7) ? `${x.slice(8, 10)}–${dm(y)}` : `${dm(x)}–${dm(y)}`);
    const out = {ate: ultima, rotulo_atual: faixa(p.periodo_inicio, ultima), rotulo_anterior: faixa(antIni, antFim), tem_anterior: !!b};
    mk6CamposDia.forEach((k) => {
      out[k] = a[k];
      out[`ant_${k}`] = b ? b[k] : null;
      out[`var_${k}`] = b && b[k] ? (a[k] - b[k]) / b[k] : null;
    });
    return [out];
  },
});

dash.calc('metas_periodo', {
  inputs: ['metas', 'periodo_atual', 'linhas_salvas', 'diario'],
  title: 'Metas de caixa do período e ritmo',
  description: 'Metas de caixa do CRM para o período escolhido no topo. O ritmo conta dias úteis (segunda a sexta) até o último dia com dados: "deveria estar" = meta × dias úteis passados ÷ dias úteis do mês; projeção = realizado ÷ dias úteis passados × dias úteis do mês.',
  fn: (metas, periodo_atual, linhas_salvas, diario) => {
    const p = periodo_atual[0];
    if (!p) return [];
    const doPeriodo = metas.filter((m) => m.periodo === p.periodo);
    if (!doPeriodo.length) return [];
    const dentro = diario.filter((r) => r.data >= p.periodo_inicio && r.data <= p.periodo_fim);
    const ultima = dentro.length ? dentro.reduce((m, r) => (r.data > m ? r.data : m), p.periodo_inicio) : p.periodo_fim;
    const duTotal = mk6DiasUteis(p.periodo_inicio, p.periodo_fim);
    const duPassados = mk6DiasUteis(p.periodo_inicio, ultima);
    const linhas = linhas_salvas.filter((r) => r.periodo === p.periodo);
    const fatSdr = (nome) => linhas.filter((r) => String(r.pre_vendas || '').trim() === nome).reduce((s, r) => s + mk6Num(r.faturamento), 0);
    return doPeriodo.map((m) => {
      const realizado = m.escopo === 'empresa' ? mk6Num(p.caixa_coletado) : fatSdr(m.pre_vendas);
      const alvo = mk6Num(m.alvo);
      const esperado = duTotal ? (alvo * duPassados) / duTotal : null;
      return {
        id: m.id, escopo: m.escopo, pre_vendas: m.pre_vendas || '', metrica: m.metrica,
        alvo, realizado: Math.round(realizado * 100) / 100,
        pct: alvo ? realizado / alvo : null,
        esperado, diferenca: esperado === null ? null : realizado - esperado,
        projecao: duPassados ? (realizado / duPassados) * duTotal : null,
        falta: Math.max(0, alvo - realizado),
        du_total: duTotal, du_passados: duPassados, du_restantes: Math.max(0, duTotal - mk6DiasUteis(p.periodo_inicio, mk6DiaMais(ultima, -1))),
        ate: ultima,
      };
    }).sort((a, b) => (a.escopo === 'empresa' ? -1 : b.escopo === 'empresa' ? 1 : b.alvo - a.alvo || a.pre_vendas.localeCompare(b.pre_vendas)));
  },
});

dash.calc('geral_diario_sdr', {
  inputs: ['diario', 'geral_periodos'],
  title: 'No-show, reagendamentos e desmarcadas por pré-vendas (seção 04)',
  description: 'Dados diários do CRM dentro do período mostrado na seção 04, somados por pré-vendas. Taxa de no-show = no-shows ÷ (no-shows + comparecimentos).',
  fn: (diario, geral_periodos) => mk6DiarioPorSdr(mk6DiarioNosPeriodos(diario, geral_periodos)),
});

dash.calc('sdr_diario', {
  inputs: ['diario', 'sdr_periodos'],
  title: 'No-show, reagendamentos e desmarcadas por pré-vendas (seção 05)',
  description: 'Dados diários do CRM dentro do período mostrado na seção 05, somados por pré-vendas. Taxa de no-show = no-shows ÷ (no-shows + comparecimentos).',
  fn: (diario, sdr_periodos) => mk6DiarioPorSdr(mk6DiarioNosPeriodos(diario, sdr_periodos)),
});
