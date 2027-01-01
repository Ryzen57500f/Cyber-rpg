const test=require('node:test'), assert=require('node:assert'), vm=require('node:vm'), fs=require('node:fs');
function setup(sb, over={}){
  const els={}, store={};
  const ctx={STATE:{name:'A',hp:50,lvl:3,gold:7,servers:[false],log:['x']},gameSocket:null,wsAuthOk:false,connectWebSocket(){},renderHub(){},
    $:id=>els[id]??={textContent:'',classList:{contains:()=>false}}, localStorage:{setItem:(k,v)=>store[k]=v,getItem:k=>store[k]??null,removeItem:k=>delete store[k]}, getSupabase:()=>sb, ...over};
  vm.createContext(ctx); vm.runInContext(fs.readFileSync('js/auth.js','utf8'),ctx);
  return {ctx,els,store,run:c=>vm.runInContext(c,ctx)};
}
test('ошибка входа показывается, прогресс цел',async()=>{
  const t=setup({auth:{signInWithPassword:async()=>({error:{message:'bad'}})}});
  await t.run("signIn('a@b.c','1')"); assert.match(t.els.authStatus.textContent,/bad/); assert.strictEqual(t.ctx.STATE.gold,7);
});
test('импорт: мусор отклоняется, HTML и log вычищаются, есть резервная копия',()=>{
  const t=setup({});
  assert.strictEqual(t.run("importSave('не json')"),false); assert.strictEqual(t.run("importSave('{\"hp\":1}')"),false);
  assert.strictEqual(t.ctx.STATE.gold,7);
  assert.strictEqual(t.run(`importSave(JSON.stringify({hp:9,lvl:4,servers:[true],name:'<img>',log:['<script>']}))`),true);
  assert.deepStrictEqual([t.ctx.STATE.gold,t.ctx.STATE.name,t.ctx.STATE.log.join()],[7,'img','x']);
  assert.match(t.store.cyberrpg_backup,/"hp":50/);
});
test('награда берётся из battle_end ровно один раз',()=>{
  const calls=[];
  const t=setup({}, {handleServerMessage(){ calls.push('orig'); }, sendGameAction(){}, endBattleFromServer:(w,m)=>calls.push([w,m.xp])});
  t.run("handleServerMessage({type:'battle_state',finished:true,xp:0}); handleServerMessage({type:'battle_end',result:'win',xp:18})");
  assert.deepStrictEqual(calls,[[true,18]]);
});
test('локальный прогресс не затирается повторным входом и возвращается; офлайн действия блокируются',()=>{
  const done=[]; const t=setup({}, {rest:()=>done.push(1), log(){}});
  t.run("enterOnline(); STATE.gold=999; enterOnline(); rest()");
  assert.strictEqual(done.length,0); t.run('leaveOnline()'); assert.strictEqual(t.ctx.STATE.gold,7);
});
test('импорт: чужие значения отклоняются, настоящий экспорт принимается',()=>{
  const d=require('../js/data.js'), t=setup({}, {...d, STATE:JSON.parse(JSON.stringify(d.STATE))});
  for(const bad of [{gold:1e12},{weapon:'Меч бога'},{skills:{'Взлом':99}},{resources:{'нет':1}},{lvl:-1}])
    assert.strictEqual(t.run(`importSave(${JSON.stringify(JSON.stringify({...d.STATE,...bad}))})`),false,JSON.stringify(bad));
  assert.strictEqual(t.run(`importSave(${JSON.stringify(JSON.stringify({version:2,state:d.STATE}))})`),true);
  assert.strictEqual(t.run(`importSave(${JSON.stringify(JSON.stringify({version:9,state:d.STATE}))})`),false);
});
