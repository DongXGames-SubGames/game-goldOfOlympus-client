import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile,writeFile,mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import ts from 'typescript';

// Transpile the current production sources, not copies of the implementation.
const dir=path.resolve('.cache/logic');await mkdir(dir,{recursive:true});
for(const name of ['rules','ledger','autoplay','presentation','adapter','localGateway','runtimeGateway']){
  const source=await readFile(`src/game/${name}.ts`,'utf8');
  const result=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText.replace(/(['"])\.\/(rules|adapter|ledger|localGateway)\1/g, "'./$2.mjs'");
  await writeFile(path.join(dir,`${name}.mjs`),result);
}
const rules=await import(pathToFileURL(path.join(dir,'rules.mjs')).href);
const ledger=await import(pathToFileURL(path.join(dir,'ledger.mjs')).href);
const autoplay=await import(pathToFileURL(path.join(dir,'autoplay.mjs')).href);
const presentation=await import(pathToFileURL(path.join(dir,'presentation.mjs')).href);
test('original autoplay defaults and seven options are complete',()=>{
  assert.deepEqual(autoplay.AUTO_COUNTS,[10,25,50,75,100,500,1000]);
});
test('advanced autoplay parses currency cents and multiples without accepting invalid precision',()=>{
  assert.equal(autoplay.limitCents('20','multiple',200),4000);
  assert.equal(autoplay.limitCents('20.05','amount',200),2005);
  assert.equal(autoplay.limitCents('0','amount',200),0);
  for(const value of ['-1','1.234','1e2','Infinity','', 'NaN'])assert.equal(autoplay.limitCents(value,'amount',200),null,value);
  assert.equal(autoplay.validateAutoLimits(240,0,240),'lossTooSmall');
  assert.equal(autoplay.validateAutoLimits(241,0,240),null);
  assert.equal(autoplay.validateAutoLimits(null,0,200),'invalid');
});
test('absolute auto limits stop inclusively, independently of the selected wager',()=>{
  assert.equal(autoplay.autoplayAmountStop(10000,9000,0,1000,0),'loss');
  assert.equal(autoplay.autoplayAmountStop(10000,9001,0,1000,0),null);
  assert.equal(autoplay.autoplayAmountStop(10000,12000,2000,0,2000),'win');
  assert.equal(autoplay.autoplayAmountStop(10000,0,200000,0,0),null);
});
test('free summary continues autoplay only when paid rounds remain and feature-stop is off',()=>{
  assert.equal(autoplay.summaryAutoClose(9,false),8);
  assert.equal(autoplay.summaryAutoClose(0,false),0);
  assert.equal(autoplay.summaryAutoClose(9,true),0);
});
const memory=()=>{let value=null;return{getItem:()=>value,setItem:(_k,v)=>value=v};};
const buildBoard=(symbol,count)=>Array.from({length:6},(_,c)=>Array.from({length:5},(_,r)=>{const n=c*5+r;return{id:String(n),symbol:n<count?symbol:9};}));

test('published paytable boundaries: 7/8/10/12/30 symbols and multiple simultaneous groups',()=>{
  for(const [count,value]of [[7,0],[8,1000],[9,1000],[10,2500],[11,2500],[12,5000],[30,5000]])assert.equal(rules.evaluate(buildBoard(0,count),100).reduce((n,p)=>n+p.amount,0),value);
  const b=buildBoard(0,8);b.flat().slice(8,16).forEach(t=>t.symbol=8);
  assert.deepEqual(rules.evaluate(b,100).map(p=>[p.symbol,p.amount]),[[0,1000],[8,30]]);
});
test('scripted no-win is a legal 30-cell board without fabricated awards',()=>{
  const r=rules.generateRound(200,19,'no-win');assert.equal(r.totalWin,0);assert.equal(r.spins.length,1);assert.equal(r.spins[0].steps.length,1);assert.ok(rules.validateBoard(r.spins[0].steps[0].board));
});
test('refill preserves six existing Scatter symbols and never mutates prior board snapshots',()=>{
  const prior=buildBoard(0,24);
  const preserved=new Set(prior.flat().map(t=>t.id));
  const snapshot=structuredClone(prior);
  const incoming=prior.map(col=>col.slice());incoming[0][0]={id:'new-scatter',symbol:9};
  const result=rules.constrainScatters(incoming,preserved);
  assert.equal(result.flat().filter(t=>t.symbol===9).length,6);
  assert.equal(result[0][0].symbol,8);
  assert.deepEqual(prior,snapshot);
  assert.equal(incoming[0][0].symbol,9);
});
test('four Scatter starts exactly 15 free spins before any re-triggers, and never multiplies its 3× award',()=>{
  const r=rules.generateRound(200,2026,'free');assert.equal(r.spins[0].awarded,15);assert.equal(r.spins[0].scatterCount,4);assert.equal(r.spins[0].scatterWin,600);assert.equal(r.spins[0].remaining,15);assert.ok(r.spins.slice(1).every(s=>s.free));
  assert.equal(r.spins.length-1,15+r.spins.slice(1).reduce((n,s)=>n+s.awarded,0));
});
test('buy and rush charge their own published cost factors',()=>{
  assert.equal(rules.generateRound(200,12,'no-win',false,true).cost,240);
  const r=rules.generateRound(200,12,'random',true,true);assert.equal(r.cost,20000);assert.equal(r.spins[0].awarded,15);
});
test('1,000 seeds preserve payout arithmetic, legal refill survivors, free counts, and cap',()=>{
  let witnessedMultiplier=false,witnessedRetainedTotal=false;
  for(let seed=1;seed<=1000;seed++){
    const round=rules.generateRound(200,seed,seed%7===0?'free':'random',seed%13===0,seed%3===0);
    assert.ok(ledger.validRound(round),`seed ${seed}`);assert.equal(round.totalWin,round.spins.reduce((n,s)=>n+s.totalWin,0));assert.ok(round.totalWin<=1000000);
    let previousMultiplier=0,remaining=0,paid=0;
    for(const [i,spin]of round.spins.entries()){
      assert.equal(spin.free,i>0);if(spin.free)remaining--;
      remaining+=spin.awarded;assert.equal(spin.remaining,remaining);
      assert.equal(spin.tumbleWin,spin.steps.reduce((n,s)=>n+s.rawWin,0));
      const final=spin.steps.at(-1).board;
      const added=spin.tumbleWin>0?final.flat().reduce((n,t)=>n+(t.multiplier??0),0):0;
      if(spin.free){previousMultiplier+=added;assert.equal(spin.multiplier,previousMultiplier);if(previousMultiplier>0&&added===0&&spin.tumbleWin>0)witnessedRetainedTotal=true;}
      const multiplier=added>0?(spin.free?previousMultiplier:added):1;
      assert.equal(spin.totalWin,Math.min(spin.tumbleWin*multiplier+spin.scatterWin,round.bet*5000-paid));
      paid+=spin.totalWin;if(added>0)witnessedMultiplier=true;
      for(const [stepIndex,step]of spin.steps.entries()){
        assert.ok(rules.validateBoard(step.board));assert.deepEqual(rules.evaluate(step.board,round.bet),step.pays);
        if(stepIndex){const previous=spin.steps[stepIndex-1];const removed=new Set(previous.pays.flatMap(p=>p.ids));for(let c=0;c<6;c++){const kept=previous.board[c].filter(t=>!removed.has(t.id));assert.deepEqual(step.board[c].slice(5-kept.length),kept);}}
      }
      assert.equal(spin.steps.at(-1).pays.length,0);
    }
  }
  assert.ok(witnessedMultiplier);assert.ok(witnessedRetainedTotal);
});
test('atomic debit, reload of pending, one settlement, and idempotent retry',()=>{
  const store=memory(),original=ledger.freshState(),round=rules.generateRound(original.bet,812,'multiplier');
  const pending=ledger.begin(original,round,store);assert.equal(original.balance,1000000);assert.equal(pending.balance,1000000-round.cost);
  const restored=ledger.loadState(store);assert.equal(restored.warning,false);assert.equal(restored.state.pending.id,round.id);
  const settled=ledger.settle(restored.state,round.id,store);assert.equal(settled.balance,1000000-round.cost+round.totalWin);assert.equal(settled.history.length,1);assert.equal(settled.pending,null);
  assert.equal(ledger.settle(settled,round.id,store),settled);assert.throws(()=>ledger.begin(settled,round,store));
});
test('failed persistence cannot debit or credit in-memory state; settlement can be retried',()=>{
  const bad={setItem(){throw new Error('QuotaExceededError');}},good=memory(),s=ledger.freshState(),r=rules.generateRound(s.bet,223,'win');
  assert.throws(()=>ledger.begin(s,r,bad));assert.equal(s.balance,1000000);assert.equal(s.pending,null);
  const pending=ledger.begin(s,r,good);assert.throws(()=>ledger.settle(pending,r.id,bad));assert.equal(pending.balance,1000000-r.cost);assert.equal(pending.pending.id,r.id);
  assert.equal(ledger.settle(pending,r.id,good).history.length,1);
});
test('insufficient funds, duplicate in-flight starts and corrupted saves are rejected',()=>{
  const s=ledger.freshState(),r=rules.generateRound(s.bet,225,'win'),store=memory();
  assert.throws(()=>ledger.begin({...s,balance:r.cost-1},r,store));const pending=ledger.begin(s,r,store);assert.throws(()=>ledger.begin(pending,r,store));
  const corrupt=structuredClone(pending);corrupt.pending.spins[0].totalWin=-1;store.setItem('',JSON.stringify(corrupt));assert.equal(ledger.loadState(store).warning,true);
  store.setItem('','{malformed');assert.equal(ledger.loadState(store).warning,true);
});
test('autoplay stops inclusively on net loss or single gross win; zero disables limits',()=>{
  assert.equal(autoplay.autoplayStopReason(100000,99000,0,200,5,0),'loss');
  assert.equal(autoplay.autoplayStopReason(100000,99001,0,200,5,0),null);
  assert.equal(autoplay.autoplayStopReason(100000,101000,1000,200,0,5),'win');
  assert.equal(autoplay.autoplayStopReason(100000,0,1000000,200,0,0),null);
});

test('original award tiers open at 20× and change inclusively at 50/100/150×',()=>{
  const bet=200;
  for(const [multiple,tier] of [[10,0],[19.995,0],[20,1],[49.995,1],[50,2],[99.995,2],[100,3],[149.995,3],[150,4],[5000,4]])assert.equal(presentation.bigWinTier(Math.round(multiple*bet),bet),tier);
  assert.equal(presentation.bigWinTier(100,0),0);
  assert.equal(presentation.bigWinDuration(2000,100),1.5);
  assert.equal(presentation.bigWinDuration(5000,100),4);
  assert.equal(presentation.bigWinDuration(10000,100),7.5);
  assert.equal(presentation.bigWinDuration(15000,100),12);
  assert.equal(presentation.bigWinDuration(20000,100),17.5);
});

test('accumulated HUD color uses its own 10/20/100 thresholds',()=>{
  for(const [n,color] of [[0,'lv'],[9,'lv'],[10,'lan'],[19,'lan'],[20,'zi'],[50,'zi'],[99,'zi'],[100,'hong'],[999,'hong']])assert.equal(presentation.hudTone(n),color);
});
const {LocalOlympusGateway}=await import(pathToFileURL(path.join(dir,'localGateway.mjs')).href)
const {readLaunchOptions}=await import(pathToFileURL(path.join(dir,'runtimeGateway.mjs')).href)
const {DemoAdapter}=await import(pathToFileURL(path.join(dir,'adapter.mjs')).href)
const local=storage=>new LocalOlympusGateway(new DemoAdapter(1),()=>storage)
const intent={scenario:'win',purchased:false}
test('debug flag is exact, fixtures and speed are restricted to the supported QA routes',()=>{
  for(const value of ['', '0','true','2','01']){
    const options=readLaunchOptions(new URLSearchParams('debug='+value+'&seed=1&speed=9&hold=1&test=other'))
    assert.equal(options.debug,false)
    assert.equal(options.seed,undefined)
    assert.equal(options.hold,false)
    assert.equal(options.speed,1)
  }
  const debug=readLaunchOptions(new URLSearchParams('debug=1&test=presentation&seed=123'))
  assert.equal(debug.debug,true)
  assert.equal(debug.presentation,false)
  assert.equal(debug.seed,undefined)
  assert.equal(readLaunchOptions(new URLSearchParams('test=scenes&seed=3')).seed,3)
})
test('gateway resumes the same pending ID, preserves the debit and only credits once',async()=>{
  const storage=memory(), first=local(storage)
  first.initialize()
  const round=await first.spin(intent)
  const next=local(storage)
  assert.equal(next.initialize().state.balance,999800)
  assert.equal(next.resume().id,round.id)
  assert.throws(()=>next.reset())
  assert.throws(()=>next.configure({bet:400}))
  await assert.rejects(()=>next.spin(intent))
  const paid=next.settle(round.id)
  assert.equal(paid.balance,999940)
  assert.equal(next.settle(round.id),paid)
  assert.equal(paid.history.length,1)
  assert.throws(()=>first.resume(), /otherTab/)
  assert.equal(first.resume(),null)
})
test('an out-of-date tab cannot change the pending round or spend an old balance',async()=>{
  const storage=memory(), a=local(storage), b=local(storage)
  a.initialize();b.initialize()
  const round=await a.spin(intent)
  assert.throws(()=>b.configure({rush:true}),/otherTab/)
  assert.equal(b.pendingRoundId,round.id)
  const credited=a.settle(round.id)
  await assert.rejects(()=>b.spin(intent),/otherTab/)
  assert.deepEqual(b.snapshot(),credited)
})
test('gateway blocks a second request during result generation and rejects failed saves',async()=>{
  const storage=memory(), a=local(storage)
  a.initialize()
  const first=a.spin(intent)
  assert.throws(()=>a.configure({bet:100}))
  await assert.rejects(()=>a.spin(intent))
  await first
  const failing=local({getItem:()=>null,setItem:()=>{throw Error('quota')}})
  failing.initialize()
  await assert.rejects(()=>failing.spin(intent),/quota/)
  assert.deepEqual(failing.snapshot(),ledger.freshState())
})
test('all four named message fields are populated with matching placeholders',async()=>{
  const messages=JSON.parse(await readFile('src/locales/messages.json','utf8'))
  for(const [key,row] of Object.entries(messages)){
    assert.deepEqual(Object.keys(row),['chinese','english','indonesian','burmese'],key)
    for(const value of Object.values(row)){
      assert.ok(value.trim(),key)
      assert.deepEqual(value.match(/\{\w+\}/g),row.english.match(/\{\w+\}/g),key)
    }
  }
})

test('a damaged pending round is preserved until explicit demo reset',async()=>{
  const storage=memory()
  const damaged=JSON.stringify({...ledger.freshState(),pending:{id:'incomplete'}})
  storage.setItem(ledger.STORAGE_KEY,damaged)
  const session=local(storage)
  assert.equal(session.initialize().warning,true)
  await assert.rejects(()=>session.spin(intent),/invalidSave/)
  assert.throws(()=>session.configure({bet:100}),/invalidSave/)
  assert.equal(storage.getItem(),damaged)
  session.reset()
  assert.equal((await session.spin(intent)).cost,200)
})
test('invalid presentation links cannot leave the idle game locked',()=>{
  const opts=q=>readLaunchOptions(new URLSearchParams('test=presentation&'+q))
  assert.equal(opts('scene=bogus').presentation,false)
  assert.equal(opts('scene=none').presentation,true)
  assert.equal(opts('scene=none&free=1').presentation,true)
  assert.equal(opts('scene=summary').presentation,true)
})
