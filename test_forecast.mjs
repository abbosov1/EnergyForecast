import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {nextDay,replay,weeklyNextDay,parseHourlyHistory} from './webapp/forecast.mjs'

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
