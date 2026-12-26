import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {nextDay,replay} from './webapp/forecast.mjs'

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
