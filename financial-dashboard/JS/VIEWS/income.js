import { el,button,setStatus } from '../CORE/dom.js?v=1';
import { today,listAccounts } from '../SERVICES/accounts.service.js?v=4';
import { listTransactionCategories } from '../SERVICES/categories.service.js?v=3';
import { paymentMethods } from '../SERVICES/transactions.service.js?v=2';
import { cents,formatCents } from '../CORE/money.js?v=1';
import { frequencies,listIncomeSources,listIncomeOccurrences,saveIncomeSource,toggleIncomeSource,deleteIncomeSource,generateIncomeMonth,receiveIncome,undoIncomeReceipt,incomeTotals,validateIncomeSource,validateIncomeReceipt } from '../SERVICES/income.service.js?v=1';
export function initIncome(router) {
  const root=document.querySelector('#income'), $=id=>root.querySelector('#income-'+id);
  const month=$('month'), status=$('status'), sourceList=$('sources'), occurrenceList=$('occurrences');
  const sourceDialog=$('source-dialog'), receiptDialog=$('receipt-dialog'), sourceForm=$('source-form'), receiptForm=$('receipt-form');
  const field=(form,name)=>form.elements.namedItem(name), dateLabel=date=>date.split('-').reverse().join('/');
  let sources=[],rows=[],accounts=[],categories=[],editing=null,receiving=null,busy=false,ready=false;
  month.value=today().slice(0,7);
  for(const [value,label] of Object.entries(frequencies)) field(sourceForm,'frequency').add(new Option(label,value));
  for(const [value,label] of Object.entries(paymentMethods)) field(receiptForm,'payment_method').add(new Option(label,value));
  function controls() {
    root.setAttribute('aria-busy',String(busy));
    $('refresh').disabled=busy; month.disabled=busy;
    $('add').disabled=$('generate').disabled=busy||!ready;
    for(const list of [sourceList,occurrenceList]) list.querySelectorAll('button').forEach(b=>b.disabled=busy||!ready);
    for(const form of [sourceForm,receiptForm]) form.querySelectorAll('input,select,button').forEach(b=>b.disabled=busy);
  }
  function name(items,id) { return items.find(item=>item.id===id)?.name ?? 'Registro indisponível'; }
  const activeIncomeCategories=()=>categories.filter(c=>c.type==='income'&&c.is_active);
  function categoryLabel(id) {
    const category=categories.find(c=>c.id===id);
    return category ? category.name+(category.is_active?'':' (inativa)') : 'Categoria indisponível';
  }
  function render() {
    sourceList.replaceChildren(); occurrenceList.replaceChildren();
    for(const key of ['planned','received','pending']) $(key).textContent='—';
    if(!ready) return;
    const totals=incomeTotals(rows);
    for(const key of Object.keys(totals)) $(key).textContent=formatCents(totals[key]);
    if(!sources.length) sourceList.append(el('p','Nenhuma origem cadastrada.','empty-state'));
    for(const source of sources) {
      const card=el('article',null,'account-card'), actions=el('div',null,'component-actions');
      const state=el('span',source.is_active?'Ativo':'Inativo','account-state'); state.dataset.active=String(source.is_active);
      const head=el('div',null,'account-card-heading'); head.append(el('h3',source.name),state);
      actions.append(button('Editar',()=>openSource(source)),button(source.is_active?'Desativar':'Reativar',()=>mutate(()=>toggleIncomeSource(source),'Situação atualizada.')),
        button('Excluir',()=>{if(window.confirm('Excluir esta origem? Origens com previsões não podem ser excluídas.')) mutate(()=>deleteIncomeSource(source.id),'Origem excluída.');},'button-danger'));
      card.append(head,el('p',formatCents(cents(source.amount)),'account-amount'),el('p',frequencies[source.frequency]+' · Desde '+dateLabel(source.first_date),'muted'),el('p',name(categories,source.category_id),'muted'),actions); sourceList.append(card);
    }
    if(!rows.length) occurrenceList.append(el('p','Nenhuma previsão gerada neste mês. Use Gerar previsões.','empty-state'));
    for(const row of rows) {
      const card=el('article',null,'account-card transaction-card'), actions=el('div',null,'component-actions');
      const state=el('span',row.transaction_id?'Recebido':row.planned_date<today()?'Pendente (atrasado)':'Previsto','account-state'); state.dataset.active=String(Boolean(row.transaction_id));
      const head=el('div',null,'account-card-heading'); head.append(el('h3',row.name),state);
      card.append(head,el('p','Previsão: '+dateLabel(row.planned_date),'muted'),el('p',formatCents(cents(row.planned_amount)),'account-amount'),el('p','Categoria prevista: '+categoryLabel(row.category_id),'muted'));
      if(row.transaction_id) {
        card.append(el('p','Recebido: '+formatCents(cents(row.transaction.amount))+' · '+dateLabel(row.transaction.transaction_date)),el('p',name(accounts,row.transaction.account_id),'muted'),el('p','Categoria recebida: '+categoryLabel(row.transaction.category_id),'muted'));
        actions.append(button('Desfazer recebimento',()=>{if(window.confirm('Excluir a movimentação vinculada e restaurar a previsão? O saldo será recalculado.')) mutate(()=>undoIncomeReceipt(row),'Recebimento desfeito.',true);},'button-danger'));
      } else if(activeIncomeCategories().length) {
        actions.append(button('Confirmar recebimento',()=>openReceipt(row)));
      } else card.append(el('p','Cadastre ou reative uma categoria de receita para confirmar o recebimento.','muted'));
      card.append(actions); occurrenceList.append(card);
    }
  }
  async function load(message='') {
    if(busy) return false;
    busy=true; ready=false; controls(); render(); setStatus(status,'Carregando rendimentos…');
    try {
      [sources,rows,accounts,categories]=await Promise.all([listIncomeSources(),listIncomeOccurrences(month.value),listAccounts(),listTransactionCategories()]);
      incomeTotals(rows); ready=true; render(); setStatus(status,message||'Rendimentos atualizados.'); return true;
    } catch { ready=false; render(); setStatus(status,'Não foi possível consultar os rendimentos. Confira a conexão e a migração 05.',true); return false; }
    finally {busy=false; controls();}
  }
  async function mutate(action,message,financial=false,dialog=null) {
    if(busy||!ready) return;
    busy=true; controls(); let failure=null;
    try { await action(); } catch(e) { failure=e; }
    finally {busy=false; if(dialog?.open) dialog.close();}
    // Reconsultar até em caso de resposta perdida; nenhuma escrita é liberada antes disso.
    const ok=await load(failure?'Confira a lista antes de tentar novamente.':message);
    if(failure&&ok) setStatus(status,failure.code==='23503'?'Registro vinculado: exclusão não permitida.':failure.code==='23514'&&failure.message==='Selecione uma categoria de receita ativa.'?'Categoria indisponível. Abra o recebimento e escolha uma categoria de receita ativa.':'Não foi possível confirmar a operação. Confira a lista antes de repetir.',true);
    if(financial) document.dispatchEvent(new Event('dashboard:financialchange'));
  }
  function fill(select,items,selected='') {
    select.replaceChildren(new Option('Selecione…',''));
    for(const item of items) select.add(new Option(item.name+(item.is_active?'':' (inativo)'),item.id));
    select.value=selected;
  }
  function openSource(source=null) {
    if(busy||!ready) return;
    editing=source; sourceForm.reset(); $('source-error').textContent='';
    $('source-title').textContent=source?'Editar rendimento':'Novo rendimento';
    for(const key of ['name','amount']) field(sourceForm,key).value=source?.[key]??'';
    field(sourceForm,'first_date').value=source?.first_date??today(); field(sourceForm,'frequency').value=source?.frequency??'monthly';
    fill(field(sourceForm,'category_id'),categories.filter(c=>c.type==='income'&&(c.is_active||c.id===source?.category_id)),source?.category_id);
    sourceDialog.showModal(); field(sourceForm,'name').focus();
  }
  function openReceipt(row) {
    if(busy||!ready||row.transaction_id) return;
    const options=activeIncomeCategories();
    if(!options.length) {setStatus(status,'Cadastre ou reative uma categoria de receita para confirmar o recebimento.',true);return;}
    receiving=row; receiptForm.reset(); $('receipt-error').textContent='';
    $('receipt-title').textContent='Confirmar recebimento: '+row.name;
    fill(field(receiptForm,'account_id'),accounts.filter(a=>a.is_active));
    const originalActive=options.some(c=>c.id===row.category_id);
    fill(field(receiptForm,'category_id'),options,originalActive?row.category_id:'');
    $('receipt-original-category').textContent='Categoria prevista: '+categoryLabel(row.category_id)+'. '+(originalActive?'A escolha altera apenas a receita efetiva.':'Escolha outra categoria ativa; a previsão original será preservada.');
    field(receiptForm,'date').max=today(); field(receiptForm,'date').value=row.planned_date<=today()?row.planned_date:today();
    field(receiptForm,'amount').value=row.planned_amount; field(receiptForm,'payment_method').value='bank_transfer';
    receiptDialog.showModal(); field(receiptForm,'account_id').focus();
  }
  sourceForm.addEventListener('submit',event=>{
    event.preventDefault(); if(busy||!ready) return;
    const values=Object.fromEntries(new FormData(sourceForm));
    try {validateIncomeSource(values,categories,editing);} catch(e){$('source-error').textContent=e.message;return;}
    mutate(()=>saveIncomeSource(values,categories,editing),'Origem salva. Gere as previsões dos meses desejados.',false,sourceDialog);
  });
  receiptForm.addEventListener('submit',event=>{
    event.preventDefault(); if(busy||!ready) return;
    const values=Object.fromEntries(new FormData(receiptForm));
    try {validateIncomeReceipt(values,accounts,categories);} catch(e){$('receipt-error').textContent=e.message;return;}
    return mutate(()=>receiveIncome(receiving,values,accounts,categories),'Recebimento confirmado.',true,receiptDialog);
  });
  for(const [dialog,id] of [[sourceDialog,'source-cancel'],[receiptDialog,'receipt-cancel']]) {
    dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();}); $(id).addEventListener('click',()=>{if(!busy)dialog.close();});
  }
  $('add').addEventListener('click',()=>openSource()); $('refresh').addEventListener('click',()=>load());
  $('generate').addEventListener('click',()=>mutate(()=>generateIncomeMonth(month.value),'Previsões atualizadas. Meses já gerados preservam os valores originais.'));
  month.addEventListener('change',()=>load());
  document.addEventListener('dashboard:routechange',e=>{if(e.detail.route==='income')load();});
  controls(); if(router.current==='income')load();
}
