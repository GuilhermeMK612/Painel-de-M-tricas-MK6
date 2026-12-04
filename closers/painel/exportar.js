document.getElementById('baixar').onclick=()=>{
  const groups={
    periodo:['inicio','fim','data','closer','funil','oportunidades','agendadas','reunioes','r2','apresentadas','vendas','novos_clientes','contrato','caixa','dias_fechamento','perdas','no_shows','sem_status','reagendamentos','cancelamentos','transferencias'],
    venda:['data','closer','funil','cliente','contrato','caixa'],
    produto:['inicio','fim','data','closer','funil','nome','vendas','contrato','caixa'],
    canal:['inicio','fim','data','closer','funil','nome','vendas','contrato','caixa'],
    motivo:['inicio','fim','data','closer','funil','nome','quantidade'],
  };
  const rows=(dash.data('registros').data||[]).filter(row=>Object.hasOwn(groups,row.tipo)).map(row=>
    Object.fromEntries(['id','tipo',...groups[row.tipo]].filter(key=>Object.hasOwn(row,key)).map(key=>[key,row[key]]))
  );
  const csv=mk6Schema.exportCsv(rows,[...new Set(["id","tipo",...Object.values(groups).flat()])]);
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');
  a.href=url;
  a.download='mk6-crm-closers.csv';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
};

document.getElementById("bloquear").onclick=()=>window.mk6Acesso.sair();
