import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, readdir, rm, writeFile, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url));
const sandbox = await mkdtemp(join(tmpdir(), 'financial-regression-'));
after(() => rm(sandbox, { recursive: true, force: true }));
await cp(join(root, 'JS'), join(sandbox, 'JS'), { recursive: true });
await writeFile(join(sandbox, 'package.json'), '{"type":"module"}\n');
// Replace only the external client in a disposable copy. Never contact Supabase.
await writeFile(join(sandbox, 'JS/CORE/supabase.js'), 'export const supabase = {};\n');
const load = path => import(pathToFileURL(join(sandbox, 'JS', path.split('?')[0])).href + (path.includes('?') ? '?' + path.split('?')[1] : ''));
const { supabase } = await load('CORE/supabase.js?v=2');
const auth = await load('CORE/auth.js?v=3');
const { cents, formatCents, sumCents } = await load('CORE/money.js?v=1');
const { execute, readAll } = await load('CORE/database.js?v=2');
const { validateAccount, today } = await load('SERVICES/accounts.service.js?v=4');
const { validateCategory } = await load('SERVICES/categories.service.js?v=3');
const { validateTransaction, monthBounds } = await load('SERVICES/transactions.service.js?v=2');
const { summarize } = await load('VIEWS/dashboard.js?v=2');
const income = await load('SERVICES/income.service.js?v=1');
const day = '2020-01-15';
const accounts = [
  { id: 'a', is_active: true, balance_start_date: '2020-01-01' },
  { id: 'b', is_active: true, balance_start_date: '2020-01-01' },
  { id: 'closed', is_active: false, balance_start_date: '2020-01-01' }
];
const categories = [
  { id: 'food', type: 'expense', is_active: true },
  { id: 'salary', type: 'income', is_active: true },
  { id: 'old', type: 'expense', is_active: false }
];
const expense = { type: 'expense', description: ' Teste ', amount: '10,50', transaction_date: day, account_id: 'a', category_id: 'food', payment_method: 'pix' };

function fakeAuth({ allowed = true, logoutError = null, session = true, rpcError = null } = {}) {
  const user = { id: 'fake-user' };
  let calls = 0;
  supabase.rpc = async name => { assert.equal(name, 'is_financial_owner'); return { data: allowed, error: rpcError }; };
  supabase.auth = {
    signInWithPassword: async () => ({ data: { user }, error: null }),
    getSession: async () => ({ data: { session: session ? {} : null }, error: null }),
    getUser: async () => ({ data: { user }, error: null }),
    signOut: async options => { assert.equal(options.scope, 'local'); calls++; return { error: logoutError }; }
  };
  return { user, calls: () => calls };
}

test('authorized login and recovered session', async () => {
  const mock = fakeAuth();
  assert.equal(await auth.signIn('test@example.invalid', 'synthetic'), mock.user);
  assert.equal(await auth.getUser(), mock.user);
  assert.equal(mock.calls(), 0);
});
test('denial survives a failed logout', async () => {
  const error = new Error('simulated network error');
  const mock = fakeAuth({ allowed: false, logoutError: error });
  await assert.rejects(auth.signIn('test@example.invalid', 'synthetic'), e => e.code === 'ACCESS_DENIED' && e.cause === error);
  await assert.rejects(auth.getUser(), e => e.code === 'ACCESS_DENIED');
  assert.equal(mock.calls(), 2);
});
test('denial survives a thrown logout exception', async () => {
  fakeAuth({ allowed: false });
  supabase.auth.signOut = async () => { throw new Error('offline'); };
  await assert.rejects(auth.getUser(), { code: 'ACCESS_DENIED' });
});
test('missing session and RPC failure do not authorize', async () => {
  fakeAuth({ session: false });
  assert.equal(await auth.getUser(), null);
  const error = new Error('RPC failed');
  fakeAuth({ rpcError: error });
  await assert.rejects(auth.getUser(), e => e === error);
});
test('money conversion, formatting and exact sums', () => {
  assert.equal(cents('0.01') + cents('0.02'), 3n);
  assert.equal(cents('-1.09'), -109n);
  assert.equal(sumCents([{ n: '999999999999.99' }, { n: '0.01' }], 'n'), 100000000000000n);
  assert.match(formatCents(-1n), /^-.*0,01$/);
  for (const value of [null, 'NaN', 'Infinity', '1.001', Number.MAX_SAFE_INTEGER]) assert.throws(() => cents(value));
});
test('account and category validation', () => {
  assert.deepEqual(validateAccount({ name: ' A ', type: 'checking', initial_balance: '-10,25', balance_start_date: day }), { name: 'A', type: 'checking', initial_balance: '-10.25', balance_start_date: day });
  for (const date of ['2020-02-30', '9999-01-01']) assert.throws(() => validateAccount({ name: 'A', type: 'checking', initial_balance: '0', balance_start_date: date }));
  assert.deepEqual(validateCategory({ name: ' A ', type: 'expense', color: '#abcdef' }), { name: 'A', type: 'expense', color: '#ABCDEF' });
  assert.throws(() => validateCategory({ name: 'A', type: 'transfer', color: '#abcdef' }));
});
test('expense and transfer payloads contain only business fields', () => {
  const normal = validateTransaction({ ...expense, user_id: 'ignored', id: 'ignored' }, accounts, categories);
  assert.equal(normal.amount, '10.50'); assert.equal(normal.description, 'Teste');
  assert.equal(normal.destination_account_id, null); assert.equal(normal.notes, null);
  assert.ok(!('id' in normal) && !('user_id' in normal));
  const transfer = validateTransaction({ ...expense, type: 'transfer', destination_account_id: 'b' }, accounts, categories);
  assert.equal(transfer.destination_account_id, 'b');
  assert.equal(transfer.category_id, null); assert.equal(transfer.payment_method, null);
});
test('reject invalid transaction dates, amounts and relationships', () => {
  for (const change of [{ amount: '0' }, { amount: '-1' }, { amount: '0.001' }, { transaction_date: '2019-12-31' }, { transaction_date: '9999-01-01' }, { transaction_date: '2020-02-30' }, { category_id: 'salary' }, { account_id: 'closed' }, { category_id: 'old' }, { type: 'transfer', destination_account_id: 'a' }, { payment_method: 'credit' }]) {
    assert.throws(() => validateTransaction({ ...expense, ...change }, accounts, categories));
  }
});
test('preserve existing inactive links only in the same role', () => {
  const old = { ...expense, account_id: 'closed', category_id: 'old' };
  assert.equal(validateTransaction(old, accounts, categories, old).account_id, 'closed');
  assert.throws(() => validateTransaction({ ...expense, type: 'transfer', destination_account_id: 'closed' }, accounts, categories, old));
});
test('monthly interval and summary exclude internal transfers', () => {
  assert.deepEqual(monthBounds('2020-12'), ['2020-12-01', '2021-01-01']);
  assert.deepEqual(monthBounds(today().slice(0, 7))[0], today().slice(0, 7) + '-01');
  assert.throws(() => monthBounds('2020-13')); assert.throws(() => monthBounds('9999-01'));
  const summary = summarize([{ type: 'income', amount: '30' }, { type: 'expense', amount: '10', category_id: 'food' }, { type: 'transfer', amount: '20' }]);
  assert.equal(summary.income, 3000n); assert.equal(summary.expense, 1000n);
  assert.deepEqual([...summary.byCategory], [['food', 1000n]]);
});
test('pagination continues even when server pages are shorter than requested', async () => {
  const source = Array.from({ length: 405 }, (_, id) => ({ id }));
  const offsets = [];
  const rows = await readAll(() => ({ range(start, end) {
    offsets.push(start); assert.equal(end, start + 199);
    return { abortSignal: async () => ({ data: source.slice(start, start + 80), error: null }) };
  } }));
  assert.deepEqual(rows, source); assert.deepEqual(offsets, [0, 80, 160, 240, 320, 400, 405]);
});
test('read errors are not converted into empty lists', async () => {
  const error = new Error('simulated query failure');
  await assert.rejects(execute({ abortSignal: async () => ({ data: null, error }) }), e => e === error);
  await assert.rejects(readAll(() => ({ range: () => ({ abortSignal: async () => ({ data: null, error: null }) }) })), /inválida/);
});

test('income source and receipt validation, including future forecasts', () => {
  const source = { name:' Salário ', category_id:'salary', amount:'100,50', first_date:'2099-01-31', frequency:'monthly' };
  assert.equal(income.validateIncomeSource(source,categories).amount,'100.50');
  for (const change of [{category_id:'food'},{amount:'0'},{first_date:'2020-02-30'},{frequency:'daily'}]) assert.throws(()=>income.validateIncomeSource({...source,...change},categories));
  assert.deepEqual(income.incomeMonthBounds('2099-12'),['2099-12-01','2100-01-01']);
  assert.throws(()=>income.incomeMonthBounds('2020-13'));
  const receipt = {account_id:'a',date:day,amount:'90,25',payment_method:'pix',category_id:'salary'};
  assert.equal(income.validateIncomeReceipt(receipt,accounts,categories).p_amount,'90.25');
  assert.equal(income.validateIncomeReceipt(receipt,accounts,categories).p_category,'salary');
  const available=[...categories,{id:'archived-income',type:'income',is_active:false}];
  for (const change of [{account_id:'closed'},{date:'9999-01-01'},{date:'2019-12-31'},{amount:'1.001'},{category_id:'food'},{category_id:'archived-income'},{category_id:'missing'},{category_id:''}]) assert.throws(()=>income.validateIncomeReceipt({...receipt,...change},accounts,available));
});
test('income totals keep forecast, actual receipt and outstanding forecast separate', () => {
  const rows = [{planned_amount:'100.00',transaction_id:'r',transaction:{id:'r',amount:'90.00'}},{planned_amount:'20.10',transaction_id:null}];
  assert.deepEqual(income.incomeTotals(rows),{planned:12010n,received:9000n,pending:2010n});
  assert.throws(()=>income.incomeTotals([{planned_amount:'1',transaction_id:'missing'}]));
});
test('income receipt delegates to a single RPC keyed by occurrence', async () => {
  const original=supabase.rpc, calls=[];
  try {
    supabase.rpc=(name,args)=>({abortSignal:async()=>{calls.push([name,args]);return {data:'receipt-id',error:null};}});
    const row=Object.freeze({id:'forecast-id',category_id:'archived-income'});
    const values={account_id:'a',date:day,amount:'20.00',payment_method:'pix',category_id:'salary'};
    assert.equal(await income.receiveIncome(row,values,accounts,categories),'receipt-id');
    assert.equal(await income.receiveIncome(row,values,accounts,categories),'receipt-id');
    assert.deepEqual(calls[0],calls[1]); assert.equal(calls[0][0],'receive_income');
    assert.equal(calls[0][1].p_occurrence,'forecast-id'); assert.equal(calls[0][1].p_category,'salary');
    assert.equal(row.category_id,'archived-income');
    assert.throws(()=>income.receiveIncome(row,{...values,category_id:'food'},accounts,categories));
    assert.equal(calls.length,2);
  } finally {supabase.rpc=original;}
});

test('income confirmation can replace an archived forecast category without changing the forecast', async () => {
  const { initIncome } = await load('VIEWS/income.js?v=1');
  const globals=Object.getOwnPropertyDescriptors(globalThis), nodes=new Map();
  function node() {
    const handlers=new Map();
    return {
      value:'',disabled:false,open:false,dataset:{},children:[],textContent:'',
      addEventListener(type,fn){handlers.set(type,fn);},
      async emit(type){return handlers.get(type)?.({preventDefault(){}});},
      append(...children){this.children.push(...children);},
      replaceChildren(...children){this.children=children;},
      add(child){this.children.push(child);},
      querySelectorAll(selector){return selector==='button'?this.children.flatMap(c=>[...(c.type==='button'?[c]:[]),...(c.querySelectorAll?.('button')??[])]):[];},
      setAttribute(){},focus(){},showModal(){this.open=true;},close(){this.open=false;}
    };
  }
  const get=id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id);};
  function setupForm(id,names) {
    const form=get(id), fields=new Map(names.map(name=>[name,node()]));
    form.elements={namedItem:name=>fields.get(name)};
    form.fields=fields;
    form.reset=()=>{for(const f of fields.values())f.value='';};
    form.querySelectorAll=()=>[...fields.values()];
    return form;
  }
  setupForm('income-source-form',['name','category_id','amount','first_date','frequency']);
  const receipt=setupForm('income-receipt-form',['account_id','category_id','date','amount','payment_method']);
  const forecast=Object.freeze({id:'forecast',source_id:'source',name:'Rendimento',category_id:'planned',planned_date:day,planned_amount:'100.00',transaction_id:null});
  let rows=[forecast];
  const original={id:'planned',name:'Categoria original',type:'income',is_active:false};
  const alternative={id:'alternative',name:'Outra receita',type:'income',is_active:false};
  const expenseCategory={id:'expense',name:'Despesa',type:'expense',is_active:true};
  const options=[original,alternative,expenseCategory], calls=[];
  const originalFrom=supabase.from, originalRpc=supabase.rpc;
  const list=get('income-occurrences'), dialog=get('income-receipt-dialog');
  const category=receipt.fields.get('category_id');
  const confirmButton=()=>list.querySelectorAll('button').find(b=>b.textContent==='Confirmar recebimento');
  try {
    globalThis.document={querySelector:()=>({querySelector:selector=>get(selector.slice(1)),setAttribute(){}}),createElement:node,addEventListener(){},dispatchEvent(){}};
    globalThis.Option=class {constructor(label,value){this.label=label;this.value=value;}};
    globalThis.FormData=class {constructor(form){this.entries=[...form.fields].filter(([,f])=>!f.disabled).map(([key,f])=>[key,f.value]);}[Symbol.iterator](){return this.entries[Symbol.iterator]();}};
    supabase.from=table=>{
      let offset=0;
      const q={select(){return q;},order(){return q;},gte(){return q;},lt(){return q;},range(value){offset=value;return q;},async abortSignal(){
        const data=({income_sources:[],income_occurrences:rows,accounts:[{...accounts[0],name:'Conta A'}],categories:options})[table];
        assert.ok(data,'unexpected table '+table);return {data:data.slice(offset,offset+200),error:null};
      }};
      return q;
    };
    supabase.rpc=(name,args)=>({async abortSignal(){
      calls.push([name,args]);
      rows=[{...forecast,transaction_id:'receipt',transaction:{id:'receipt',amount:args.p_amount,transaction_date:args.p_date,account_id:args.p_account,category_id:args.p_category}}];
      return {data:'receipt',error:null};
    }});
    initIncome({current:'dashboard'});
    get('income-month').value='2020-01';
    await get('income-refresh').emit('click');
    assert.equal(confirmButton(),undefined,'no active income category must not offer confirmation');
    assert.ok(list.children[0].children.some(c=>c.textContent.includes('Cadastre ou reative')));
    original.is_active=true;alternative.is_active=true;
    await get('income-refresh').emit('click');
    await confirmButton().emit('click');
    assert.equal(category.value,'planned','active original should be selected');
    await get('income-receipt-cancel').emit('click');
    original.is_active=false;
    await get('income-refresh').emit('click');
    await confirmButton().emit('click');
    assert.equal(dialog.open,true);
    assert.equal(category.value,'','archived original must require explicit selection');
    assert.deepEqual(category.children.map(c=>c.value),['','alternative']);
    assert.match(get('income-receipt-original-category').textContent,/Categoria original \(inativa\)/);
    receipt.fields.get('account_id').value='a';
    category.value='planned';await receipt.emit('submit');assert.equal(calls.length,0);
    category.value='alternative';await receipt.emit('submit');
    assert.equal(dialog.open,false);assert.equal(calls.length,1);
    assert.equal(calls[0][0],'receive_income');assert.equal(calls[0][1].p_category,'alternative');
    assert.equal(rows[0].category_id,'planned');assert.equal(forecast.category_id,'planned');
    assert.ok(list.children[0].children.some(c=>c.textContent==='Categoria prevista: Categoria original (inativa)'));
    assert.ok(list.children[0].children.some(c=>c.textContent==='Categoria recebida: Outra receita'));
  } finally {
    supabase.from=originalFrom;supabase.rpc=originalRpc;
    for(const key of ['document','Option','FormData']) {
      if(globals[key])Object.defineProperty(globalThis,key,globals[key]);else delete globalThis[key];
    }
  }
});

// Exercise the real view with minimal DOM and database doubles, without a browser.
test('lost save response restores the launch month and blocks writes until reload succeeds', async () => {
  const { initTransactions } = await load('VIEWS/transactions.js');
  const globals = Object.getOwnPropertyDescriptors(globalThis);
  const nodes = new Map(), fields = new Map();
  function node() {
    const handlers = new Map(), wrapper = { hidden: false };
    return {
      value: '', disabled: false, open: false, selectedIndex: 0, dataset: {}, children: [],
      addEventListener(type, fn) { handlers.set(type, fn); },
      async emit(type) { return handlers.get(type)?.({ preventDefault() {} }); },
      append(...children) { this.children.push(...children); },
      replaceChildren(...children) { this.children = children; },
      add(child) { this.children.push(child); },
      closest(selector) { return selector.includes('[hidden]') ? (wrapper.hidden ? wrapper : null) : wrapper; },
      querySelectorAll(selector) { return selector === 'button' ? this.children.flatMap(c => [ ...(c.type === 'button' ? [c] : []), ...c.querySelectorAll('button') ]) : []; },
      setAttribute() {}, focus() {}, showModal() { this.open = true; },
      close() { this.open = false; this.emit('close'); }
    };
  }
  const get = id => { if (!nodes.has(id)) nodes.set(id, node()); return nodes.get(id); };
  const field = name => { if (!fields.has(name)) fields.set(name, node()); return fields.get(name); };
  const form = get('transaction-form');
  for (const name of ['type', 'description', 'amount', 'transaction_date', 'account_id', 'destination_account_id', 'category_id', 'payment_method', 'notes']) field(name);
  form.elements = { namedItem: field };
  form.reset = () => { for (const f of fields.values()) f.value = ''; };
  form.querySelectorAll = () => [...fields.values()];
  const month = get('transaction-month'), filter = get('transaction-filter');
  const dialog = get('transaction-dialog'), add = get('transaction-add');
  const save = get('transaction-save'), refresh = get('transaction-refresh');
  const list = get('transaction-list');
  const queries = [], persisted = [];
  let writes = 0, failures = 0;
  const originalFrom = supabase.from;
  try {
    globalThis.document = {
      querySelector: () => ({ querySelector: selector => get(selector.slice(1)), setAttribute() {} }),
      createElement: node, addEventListener() {}, dispatchEvent() {}
    };
    globalThis.Option = class { constructor(label, value) { this.label = label; this.value = value; } };
    globalThis.FormData = class { constructor() { this.entries = [...fields].filter(([, f]) => !f.disabled).map(([k, f]) => [k, f.value]); } [Symbol.iterator]() { return this.entries[Symbol.iterator](); } };
    supabase.from = table => {
      let start, end, offset = 0, payload;
      const q = {
        select() { return q; }, order() { return q; }, single() { return q; },
        gte(key, value) { start = value; return q; }, lt(key, value) { end = value; return q; },
        range(value) { offset = value; return q; }, insert(value) { payload = value; return q; },
        async abortSignal() {
          if (payload) {
            writes++; persisted.push({ ...payload, id: 'saved-on-server' });
            return { data: null, error: new Error('response lost after commit') };
          }
          if (table === 'transactions') {
            if (!offset) {
              queries.push([start, end]);
              if (failures) { failures--; return { data: null, error: new Error('reload offline') }; }
            }
            return { data: persisted.filter(r => r.transaction_date >= start && r.transaction_date < end).slice(offset, offset + 200), error: null };
          }
          return { data: (table === 'accounts' ? accounts : categories).slice(offset, offset + 200), error: null };
        }
      };
      return q;
    };
    const router = { current: 'dashboard', navigate(route) { this.current = route; } };
    const view = initTransactions(router);
    month.value = '2020-02'; filter.value = 'income';
    await month.emit('change');
    assert.deepEqual(queries.at(-1), ['2020-02-01', '2020-03-01']);
    await add.emit('click');
    assert.equal(dialog.open, true);
    for (const [key, value] of Object.entries(expense)) field(key).value = value;
    await form.emit('submit');
    assert.equal(writes, 1); assert.equal(persisted.length, 1);
    assert.equal(month.value, '2020-01'); assert.equal(filter.value, 'all');
    assert.equal(add.disabled, true); assert.equal(save.disabled, true);
    failures = 2;
    await get('transaction-cancel').emit('click');
    // Closing starts an asynchronous reload; refresh joins the same request.
    await refresh.emit('click');
    assert.deepEqual(queries.at(-1), ['2020-01-01', '2020-02-01']);
    assert.equal(add.disabled, true); assert.equal(save.disabled, true);
    await form.emit('submit'); assert.equal(writes, 1);
    await refresh.emit('click');
    assert.equal(add.disabled, true); assert.equal(save.disabled, true);
    await view.openNewExpense();
    assert.equal(dialog.open, false, 'quick action must not reopen after uncertainty');
    assert.equal(month.value, '2020-01'); assert.equal(filter.value, 'all');
    assert.deepEqual(queries.at(-1), ['2020-01-01', '2020-02-01']);
    assert.equal(add.disabled, false); assert.equal(save.disabled, false);
    assert.equal(list.children.length, 1);
    assert.equal(list.children[0].children[0].textContent, 'Teste');
    assert.equal(writes, 1);
  } finally {
    supabase.from = originalFrom;
    for (const key of ['document', 'Option', 'FormData']) {
      if (globals[key]) Object.defineProperty(globalThis, key, globals[key]); else delete globalThis[key];
    }
  }
});

async function walk(dir) {
  const result = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) result.push(...await walk(p)); else result.push(p);
  }
  return result;
}
test('JavaScript syntax and local module paths', async () => {
  const versions = new Map();
  for (const file of (await walk(join(root, 'JS'))).filter(p => p.endsWith('.js'))) {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
    const source = await readFile(file, 'utf8');
    for (const match of source.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*)['"](\.{1,2}\/[^'"\n]+)['"]/g)) {
      const [relative, version = ''] = match[1].split('?');
      const target = resolve(dirname(file), relative);
      await access(target);
      if (versions.has(target)) assert.equal(version, versions.get(target), 'Inconsistent import version: ' + relative);
      versions.set(target, version);
    }
  }
});
test('HTML local resources, identifiers, labels and routes', async () => {
  for (const name of ['index.html', 'login.html']) {
    const html = await readFile(join(root, name), 'utf8');
    const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
    assert.equal(new Set(ids).size, ids.length, name + ': duplicate id');
    for (const m of html.matchAll(/\b(?:for|aria-labelledby)="([^"]+)"/g)) {
      for (const id of m[1].split(/\s+/)) assert.ok(ids.includes(id), name + ': missing ' + id);
    }
    for (const m of html.matchAll(/\b(?:src|href)="(\.\/[^"#]+)"/g)) await access(resolve(root, m[1].split('?')[0]));
    for (const m of html.matchAll(/\bdata-route="([^"]+)"/g)) assert.ok(ids.includes(m[1]), 'Missing route ' + m[1]);
    if (name === 'index.html') assert.match(html, /<div class="app-shell" hidden>/);
  }
});
