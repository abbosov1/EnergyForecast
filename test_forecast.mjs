import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {nextDay,replay,weeklyNextDay,parseHourlyHistory,observedThresholdComparison} from './webapp/forecast.mjs'

const load=name=>JSON.parse(readFileSync(new URL('./webapp/'+name+'.json',import.meta.url)))
const models=load('model'), report=load('report')
for (const [i,model] of models.entries()) {
  test('Walk-forward replay, zone '+(i+1),()=>{
    const error=replay(model), ref=report.zones[i]
    assert.equal(model.history.length-336,672)
    assert.equal(+error.tree.toFixed(2),ref.mae)
    assert.equal(+error.weekly.toFixed(2),ref.baseline_mae)
    assert.ok(error.blend <= (error.tree+error.weekly)/2+1e-6)
    console.log(i+1,error)
  })
}
test('One forecast only accepts past observations and aligns the lags',()=>{
  const h=Array.from({length:336},(_,i)=>i)
  const m={base:10,trees:[]}
  const out=nextDay(m,0,h)
  assert.deepEqual(out.weekly,h.slice(168,192))
  assert.equal(out.blend[0],89)
  assert.equal(out.blend[23],100.5)
  assert.throws(()=>nextDay(m,0,[...h,100000]))
  assert.throws(()=>nextDay(m,3600000,h))
  assert.throws(()=>nextDay(m,0,h.with(0,NaN)))
})


test('Unknown uploaded region uses only its own observed weekly history',()=>{
  const start=Date.UTC(2026,0,1),hour=3600000
  const rows=Array.from({length:360},(_,i)=>({time:new Date(start+i*hour).toISOString().slice(0,16).replace('T',' '),load:String(2+i%24)}))
  const parsed=parseHourlyHistory(rows)
  assert.equal(parsed.time,start+360*hour)
  assert.equal(parsed.history.length,336)
  const weekly=weeklyNextDay(parsed.time,parsed.history)
  assert.deepEqual(weekly,Array.from({length:24},(_,i)=>i+2))
  // The old default is an absolute-scale model, so it is inappropriate.
  assert.notDeepEqual(nextDay(models[0],parsed.time,parsed.history).tree,weekly)
  for(const bad of [
    rows.filter((_,i)=>i!==17),
    rows.with(17,rows[16]),
    rows.with(17,{...rows[17],load:'-1'}),
    rows.with(17,{...rows[17],load:''}),
    rows.with(17,{...rows[17],load:'Infinity'}),
    rows.with(17,{...rows[17],load:'1e300'}),
    rows.slice(0,-1),
    rows.slice(1)
  ])assert.throws(()=>parseHourlyHistory(bad))
  assert.throws(()=>weeklyNextDay(parsed.time,parsed.history.with(17,-1)))
})


test('Observed comparison on the pinned historical missed event',()=>{
  const m=models[0],t=Date.UTC(2017,11,28),idx=336+25*24
  const pred=nextDay(m,t,m.history.slice(idx-336,idx))
  for(const method of ['tree','weekly','blend']){
    const rows=pred[method].map((forecast,i)=>({time:'2017-12-28 '+String(i).padStart(2,'0')+':00',forecast,actual:m.history[idx+i]}))
    assert.deepEqual(observedThresholdComparison(rows,42956.74),{predicted:0,observed:1,confirmed:0,falseAlerts:0,missed:['18:00']})
    assert.deepEqual(observedThresholdComparison(rows,50000),{predicted:0,observed:0,confirmed:0,falseAlerts:0,missed:[]})
    assert.deepEqual(observedThresholdComparison(rows,0),{predicted:24,observed:24,confirmed:24,falseAlerts:0,missed:[]})
  }
  const first=nextDay(m,Date.UTC(2017,11,3),m.history.slice(0,336)).weekly
  const rows=first.map((forecast,i)=>({time:'2017-12-03 '+String(i).padStart(2,'0')+':00',forecast,actual:m.history[336+i]}))
  assert.deepEqual(observedThresholdComparison(rows,30000),{predicted:8,observed:6,confirmed:6,falseAlerts:2,missed:[]})
})
test('Strict equality and absent/unusable observations are not fabricated',()=>{
  const rows=Array.from({length:24},(_,i)=>({time:'2026-01-01 '+String(i).padStart(2,'0')+':00',forecast:2,actual:2}))
  rows[0].actual=3
  rows[1].forecast=3
  rows[2].actual=3;rows[2].forecast=3
  assert.deepEqual(observedThresholdComparison(rows,2),{predicted:2,observed:2,confirmed:1,falseAlerts:1,missed:['00:00']})
  for(const bad of [rows.map(r=>({...r,actual:''})),rows.slice(1),rows.with(6,rows[7]),rows.with(2,null),rows.with(2,{...rows[2],forecast:NaN})])assert.equal(observedThresholdComparison(bad,2),null)
  for(const bad of [NaN,Infinity,-1,'2'])assert.equal(observedThresholdComparison(rows,bad),null)
})

test('Uploaded demand accepts decimal/scientific values, never JS literals or underflow',()=>{
  const start=Date.UTC(2026,0,1)
  const rows=Array.from({length:336},(_,i)=>({time:new Date(start+i*3600000).toISOString().slice(0,16).replace('T',' '),load:String(100+i%24)}))
  for(const invalid of ['0xDEAD','0b1010','0o52','0XFF','0B10','0O7','-1e-324','1e-324','0.0001e-324','1e300','NaN','Infinity','2,5','-0.00001','2watts','']){
    assert.throws(()=>parseHourlyHistory(rows.with(168,{...rows[168],load:invalid})),/169-qator/,invalid)
    assert.throws(()=>parseHourlyHistory(rows.with(17,{...rows[17],load:invalid})),/18-qator/,invalid)
  }
  for(const [token,expected] of [['1e2',100],['12.125',12.125],['.5',.5],['2.',2],['+2',2],['-0',-0],[' 2 ',2],['0e-999',0],['0e-1000',0],['-0e+2',-0],['0.000e+12',0],['1e-323',1e-323],['009',9],['1E+2',100]]){
    const parsed=parseHourlyHistory(rows.with(168,{...rows[168],load:token}))
    assert.equal(weeklyNextDay(parsed.time,parsed.history)[0],expected,token)
  }
})
