(() => {
  const operation=['oportunidades','agendadas','reunioes','qualificadas','pitches','apresentadas','enviadas','vendas','novos_clientes','no_shows','sem_status','reagendamentos','cancelamentos','transferencias','perdas','followups','pendentes','tarefas','tarefas_concluidas','contatos','novos_contatos','reunioes_dia','r2','dias_fechamento','contrato','caixa','abertas','em_negociacao','paradas','atrasadas'];
  const schemas={
    periodo:['inicio','fim','data','closer','funil',...operation],
    venda:['data','closer','cliente','funil','abertura','contrato','caixa'],
    caixa:['data','closer','funil','cliente','caixa'],
    meta:['inicio','fim','closer','funil','valor'],
    produto:['inicio','fim','data','closer','funil','nome',...operation],
    canal:['inicio','fim','data','closer','funil','nome',...operation],
    oportunidade:['data','closer','funil','cliente','status','etapa','etapa_em','valor','probabilidade','previsao','proposta_em','atualizacao','proximo_followup','proxima_reuniao','vencimento','encerramento','motivo'],
    atividade:['data','closer','funil','atividade','cliente'],
    motivo:['inicio','fim','data','closer','funil','nome','quantidade'],
    qualidade:['inicio','fim','data','closer','reunioes','nota',...Array.from({length:8},(_,i)=>'nota_'+(i+1))],
    anuncio:['inicio','fim','data','funil','nome','gasto','contrato','caixa','vendas','impressoes','cliques','oportunidades','leads_meta','qualificadas','agendadas','reunioes'],
    estoque:['data','closer','funil','nome','quantidade','dias_fechamento'],
    config:['etapas','motivos','dias_parado'],
  };
  const labels={inicio:'Início',fim:'Fim',data:'Data',closer:'Closer',nome:'Nome',r2:'R2 no corte',contrato:'Valor de contrato',caixa:'Caixa coletado',status:'Situação',etapa:'Etapa atual',etapas:'Etapas (códigos separados por |)',motivos:'Motivos (separados por |)',qualificadas:'Oportunidades qualificadas',apresentadas:'Propostas apresentadas',enviadas:'Propostas enviadas'};
  const types={periodo:'Métricas de operação',venda:'Venda fechada',caixa:'Recebimento',meta:'Meta de faturamento',produto:'Produto',canal:'Canal',oportunidade:'Negociação / perda',atividade:'Follow-up / tarefa',motivo:'Total histórico por motivo',qualidade:'Avaliação de reuniões',anuncio:'Meta Ads / atribuição',config:'Configuração do funil e dos alertas'};
  const dates=new Set(['inicio','fim','data','abertura','etapa_em','previsao','proposta_em','atualizacao','proximo_followup','proxima_reuniao','vencimento','encerramento']);
  const nums=new Set([...operation,'valor','probabilidade','gasto','impressoes','cliques','leads_meta','quantidade','nota','dias_parado',...Array.from({length:8},(_,i)=>'nota_'+(i+1))]);
  const decimals=new Set(['em_negociacao','contrato','caixa','valor','probabilidade','gasto','dias_fechamento','nota',...Array.from({length:8},(_,i)=>'nota_'+(i+1))]);
  const safeId=/^[\p{L}\p{N}_.~-]{1,180}$/u;
  const isDate=value=>/^\d{4}-\d\d-\d\d$/.test(value)&&!isNaN(Date.parse(value))&&new Date(value+'T00:00Z').toISOString().slice(0,10)===value;
  function validate(raw) {
    const {id,tipo}=raw;
    const fields=Object.hasOwn(schemas,tipo)?schemas[tipo]:null;
    if(!fields || !safeId.test(String(id??''))) throw Error('Tipo ou ID inválido.');
    if(tipo==='config'&&id!=='config') throw Error('A configuração usa o ID config.');
    if(tipo!=='config'&&id==='config') throw Error('Escolha outro ID.');
    const row={id,tipo};
    for(const key of fields) {
      const val=raw[key];
      if(val==null || val==='') continue;
      if(nums.has(key)) {
        const str=String(val).trim().replace(/^R\$\s*/,'');
        const n=Number(str.includes(',')?str.replaceAll('.','').replace(',','.'):str);
        if(!Number.isFinite(n)||n<0||(!decimals.has(key)&&!Number.isSafeInteger(n))||n>1e12||key==='probabilidade'&&n>100||key.startsWith('nota')&&n>10) throw Error('Valor inválido em '+key+'.');
        row[key]=n;
      } else if(dates.has(key)) {
        const m=/^(\d\d)\/(\d\d)\/(\d{4})$/.exec(String(val));
        const s=m?[m[3],m[2],m[1]].join('-'):String(val);
        if(!isDate(s)) throw Error('Data inválida em '+key+'.');
        row[key]=s;
      } else if(key==='etapas'||key==='motivos') {
        const values=(Array.isArray(val)?val:String(val).split('|')).map(x=>String(x).trim()).filter(Boolean);
        if(values.some(x=>x.length>150) || values.length>40) throw Error('Limite excedido em '+key+'.');
        if(key==='etapas'&&values.some(x=>!['oportunidades','agendadas','reunioes','qualificadas','pitches','enviadas','vendas','apresentadas'].includes(x))) throw Error('Código de etapa inválido.');
        row[key]=[...new Set(values)];
      } else {
        const s=String(val).trim();
        if(s.length>300) throw Error('Campo longo demais: '+key+'.');
        if(s) row[key]=s;
      }
    }
    const periodic=['periodo','meta','produto','canal','motivo','qualidade','anuncio'].includes(tipo);
    if(tipo!=='config' && (!row.data && !periodic || periodic && !row.data && (!row.inicio||!row.fim||row.inicio>row.fim))) throw Error('Informe a data ou um intervalo válido.');
    if(tipo==='meta'&&(!row.inicio||!row.fim||row.valor==null)) throw Error('Informe o período e o valor da meta.');
    if(['venda','caixa','oportunidade','atividade','qualidade'].includes(tipo)&&!row.closer) throw Error('Informe o closer.');
    if(tipo==='venda'&&(row.contrato==null||!row.cliente)) throw Error('Informe o cliente e o contrato.');
    if(tipo==='caixa'&&row.caixa==null) throw Error('Informe o valor recebido.');
    if(['produto','canal','motivo','anuncio','estoque'].includes(tipo)&&!row.nome) throw Error('Informe o nome.');
    if(tipo==='atividade'&&!['followup','followup_pendente','tarefa_concluida'].includes(row.atividade)) throw Error('Selecione o tipo de atividade.');
    if(tipo==='oportunidade') {
      if(!['aberta','ganha','perdida'].includes(row.status)||!row.cliente||!row.etapa||row.valor==null) throw Error('Informe cliente, situação, etapa e valor.');
      if(row.status!=='aberta'&&(!row.encerramento||row.encerramento<row.data)) throw Error('Informe a data de encerramento.');
      if(row.status==='aberta'&&row.encerramento) throw Error('Uma negociação aberta não tem data de encerramento.');
      if(row.status==='perdida'&&!row.motivo) throw Error('Informe o motivo da perda.');
    }
    return row;
  }

  const headers=['id','tipo',...new Set(Object.values(schemas).flat())];
  function exportCsv(rows, columns=headers) {
    const quote=v=>'"'+(Array.isArray(v)?v.join('|'):String(v??'')).replaceAll('"','""')+'"';
    return '\uFEFF'+[columns.join(';'),...rows.map(r=>columns.map(k=>quote(r[k])).join(';'))].join('\r\n')+'\r\n';
  }
  function importCsv(input) {
    const csv=input.replace(/^\uFEFF/,'');
    const delim=csv.split(/\r?\n/,1)[0].includes(';')?';':',';
    const rows=[];
    let row=[],cell='',quoted=false;
    for(let i=0;i<=csv.length;i++) {
      const char=csv[i];
      if(char==='"') {
        if(quoted&&csv[i+1]==='"'){ cell+='"';i++; }
        else if(quoted||!cell) quoted=!quoted;
        else cell+=char;
      } else if(!quoted&&(char===delim||char==='\n'||char===undefined)) {
        row.push(cell.trim());cell='';
        if(char!==delim) {if(row.some(Boolean))rows.push(row);row=[];}
      } else if(char!==undefined) cell+=char;
    }
    if(quoted) throw Error('O CSV contém aspas sem fechamento.');
    const cols=rows.shift()||[];
    if(!cols.includes('id')||!cols.includes('tipo')||new Set(cols).size!==cols.length) throw Error('O CSV precisa dos cabeçalhos id e tipo, sem duplicatas.');
    const ids=new Set();
    return rows.map((values,i)=>{
      try {
        if(values.length!==cols.length) throw Error('Número de campos diferente do cabeçalho.');
        const row=validate(Object.fromEntries(cols.map((key,j)=>[key,values[j]])));
        if(ids.has(row.id)) throw Error('ID duplicado.');
        ids.add(row.id);
        return row;
      } catch(e) {throw Error('Linha '+(i+2)+': '+e.message);}
    });
  }
  globalThis.mk6Schema={schemas,labels,types,dates,nums,validate,importCsv,exportCsv,safeId};
})();
