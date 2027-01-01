import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {nextDay} from './webapp/forecast.mjs'
const model=JSON.parse(readFileSync(new URL('./webapp/model.json',import.meta.url)))

const port=18919
const server=spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1','--directory','webapp'],{stdio:'ignore'})
let browser
async function downloadRows(page,button){
 const downloaded=page.waitForEvent('download')
 await page.locator(button).click()
 const stream=await (await downloaded).createReadStream()
 let data=''
 for await(const chunk of stream)data+=chunk.toString('utf8')
 const [header,...lines]=data.trim().split(/\r?\n/)
 const keys=header.replace(/^\ufeff/,'').split(',')
 return lines.map(line=>Object.fromEntries(line.split(',').map((v,i)=>[keys[i],v])))
}
try{
 let ready=false
 for(let i=0;i<50;i++){
  try{if((await fetch('http://127.0.0.1:'+port)).ok){ready=true;break}}catch{}
  await new Promise(r=>setTimeout(r,100))
 }
 assert.ok(ready)
 browser=await chromium.launch({headless:true})
 const page=await browser.newPage({acceptDownloads:true})
 await page.goto('http://127.0.0.1:'+port)
 await page.locator('#export').waitFor()
 await page.selectOption('#forecastMethod','blend')
 const start=Date.UTC(2026,0,1)
 const rows=Array.from({length:360},(_,i)=>new Date(start+i*3600000).toISOString().slice(0,16).replace('T',' ')+','+(i%24+2))
 await page.locator('#file').setInputFiles({name:'valid.csv',mimeType:'text/csv',buffer:Buffer.from('time,load\n'+rows.join('\n'))})
 await page.waitForFunction(()=>document.querySelector('#forecastMethod').disabled)
 assert.equal(await page.locator('#forecastMethod').inputValue(),'weekly')
 assert.equal(await page.locator('#zone').isDisabled(),true)
 assert.equal(await page.locator('#date').isDisabled(),true)
 assert.match(await page.locator('#plot').innerText(),/mahalliy model emas/)
 const downloaded=page.waitForEvent('download')
 await page.locator('#export').click()
 const dl=await downloaded
 const stream=await dl.createReadStream()
 let data=''
 for await(const chunk of stream)data+=chunk.toString('utf8')
 const lines=data.trim().split(/\r?\n/)
 assert.equal(lines.length,25)
 assert.match(lines[1],/2026-01-16 00:00,weekly,2,2,/)
 assert.match(lines[24],/2026-01-16 23:00,weekly,25,25,/)
 await page.locator('#clear').click()
 assert.equal(await page.locator('#forecastMethod').inputValue(),'blend')
 assert.equal(await page.locator('#zone').isDisabled(),false)
 await page.locator('#file').setInputFiles({name:'invalid.csv',mimeType:'text/csv',buffer:Buffer.from('time,load\n'+rows.filter((_,i)=>i!==17).join('\n'))})
 await page.waitForFunction(()=>document.querySelector('#notice').className==='error')
 assert.equal(await page.locator('#forecastMethod').isDisabled(),false)
 assert.equal(await page.locator('#zone').isDisabled(),false)
 // Previously rounding to cents before the strict > comparison lost the
 // first legitimate exceedance, and exported rounded rather than original values.
 const exact=[100.004,100.001,100.0009,100.0099,...Array(20).fill(99)]
 const fine=rows.map((row,i)=>row.split(',')[0]+','+exact[i%24])
 await page.locator('#file').setInputFiles({name:'fractional.csv',mimeType:'text/csv',buffer:Buffer.from('time,load\n'+fine.join('\n'))})
 await page.waitForFunction(()=>document.querySelector('#forecastMethod').disabled)
 await page.locator('#ceiling').fill('100.001')
 assert.match(await page.locator('#peakHours').innerText(),/^2 soat/)
 const exported=await downloadRows(page,'#export')
 assert.deepEqual(exported.map(r=>Number(r.forecast)),exact)
 assert.match(await page.locator('#peakObserved').innerText(),/mavjud emas/)
 assert.doesNotMatch(await page.locator('#peakObserved').innerText(),/Haqiqiy: 0|O‘tkazib yuborilgan:/)
 assert.deepEqual(exported.map(r=>Number(r.previous_week)),exact)
 assert.ok(exported.every(r=>r.source==='uploaded_csv'&&r.method==='weekly'&&r.actual===''))
 const peaks=await downloadRows(page,'#peakCSV')
 assert.deepEqual(peaks.map(r=>r.time),['2026-01-16 00:00','2026-01-16 03:00'])
 assert.deepEqual(peaks.map(r=>Number(r.forecast)),[exact[0],exact[3]])
 assert.ok(peaks.every(r=>Number(r.limit)===100.001&&Number(r.excess)===Number(r.forecast)-Number(r.limit)&&r.source==='uploaded_csv'))
 await page.locator('#ceiling').fill('100.0099')
 assert.equal(await page.locator('#peakCSV').isDisabled(),true) // equality is not an exceedance
 await page.locator('#ceiling').fill('100.00')
 assert.match(await page.locator('#peakHours').innerText(),/^4 soat/)
 await page.locator('#ceiling').fill('99')
 assert.match(await page.locator('#peakHours').innerText(),/^4 soat/)
 await page.locator('#ceiling').fill('0')
 assert.match(await page.locator('#peakHours').innerText(),/^24 soat/)
 await page.locator('#ceiling').fill('-1')
 assert.equal(await page.locator('#peakCSV').isDisabled(),true)
 await page.locator('#clear').click()
 // Source hour 192 (one week before the forecast) must be decimal.
 // Reject text sentinels and nonzero values that Number() rounds to zero.
 const tokens=['1e2','12.125','.5','2.','+2','-0',' 2 ','0e-999','0.000e+12','1e-323','009','1E+2',...Array(12).fill('99')]
 const expectedTokens=[100,12.125,.5,2,2,0,2,0,0,1e-323,9,100,...Array(12).fill(99)]
 const decimalRows=rows.map((row,i)=>row.split(',')[0]+','+tokens[i%24])
 const upload=async(name,lines)=>page.locator('#file').setInputFiles({name,mimeType:'text/csv',buffer:Buffer.from('time,load\n'+lines.join('\n'))})
 await upload('decimal-scientific.csv',decimalRows)
 await page.waitForFunction(()=>document.querySelector('#forecastMethod').disabled)
 assert.deepEqual((await downloadRows(page,'#export')).map(r=>Number(r.forecast)),expectedTokens)
 await page.locator('#ceiling').fill('50')
 assert.match(await page.locator('#peakHours').innerText(),/^14 soat/)
 assert.deepEqual((await downloadRows(page,'#peakCSV')).map(r=>Number(r.forecast)),expectedTokens.filter(x=>x>50))
 for(const [i,invalid] of ['0xDEAD','0b1010','0o52','-1e-324','1e-324'].entries()){
   const bad=decimalRows.with(192,decimalRows[192].split(',')[0]+','+invalid)
   await upload('invalid-decimal-'+i+'.csv',bad)
   await page.waitForFunction(()=>document.querySelector('#notice').className==='error')
   assert.match(await page.locator('#notice').innerText(),/193-qator/)
   assert.equal(await page.locator('#forecastMethod').isDisabled(),false)
   assert.equal(await page.locator('#forecastMethod').inputValue(),'blend')
   assert.equal(await page.locator('#zone').isDisabled(),false)
   assert.equal(await page.locator('#date').isDisabled(),false)
   assert.match(await page.locator('#plot').innerText(),/Tarixiy sinov/)
   assert.ok((await downloadRows(page,'#export')).every(r=>r.source==='tetouan_history_zone_1'&&r.method==='blend'))
 }
 // Recovery must not retain an invalid upload or change valid forecast bytes.
 await upload('decimal-recovery.csv',decimalRows)
 await page.waitForFunction(()=>document.querySelector('#forecastMethod').disabled)
 assert.deepEqual((await downloadRows(page,'#export')).map(r=>Number(r.forecast)),expectedTokens)
 assert.match(await page.locator('#peakHours').innerText(),/^14 soat/)
 await page.locator('#clear').click()
 await page.locator('#ceiling').fill('-1')
 console.log('Browser: five malformed decimal uploads rejected, 24 valid decimal/scientific hours and 14 threshold rows match; historical recovery preserved')
 // Actual pinned Tetouan output, not a synthetic model. Provenance and all
 // unrounded prediction/actual/baseline values follow the selected history.
 await page.selectOption('#zone','1')
 const t=Date.parse((await page.locator('#date').inputValue())+'T00:00:00Z')
 const m=model[1],idx=336+(t-Date.parse(m.start.slice(0,10)+'T00:00:00Z'))/3600000
 const expected=nextDay(m,t,m.history.slice(idx-336,idx))
 for(const method of ['tree','weekly','blend']){
  await page.selectOption('#forecastMethod',method)
  const historical=await downloadRows(page,'#export')
  assert.ok(historical.every(r=>r.method===method&&r.source==='tetouan_history_zone_2'))
  assert.deepEqual(historical.map(r=>Number(r.forecast)),expected[method])
  assert.deepEqual(historical.map(r=>Number(r.previous_week)),expected.weekly)
  assert.deepEqual(historical.map(r=>Number(r.actual)),m.history.slice(idx,idx+24))
 }
 // The pinned model misses the only historical zone-one event at this threshold.
 await page.selectOption('#zone','0')
 await page.locator('#date').fill('2017-12-28')
 for(const method of ['tree','weekly','blend']){
  await page.selectOption('#forecastMethod',method)
  const before=await downloadRows(page,'#export')
  await page.locator('#ceiling').fill('42956.74')
  assert.equal(await page.locator('#peakCSV').isDisabled(),true)
  assert.match(await page.locator('#peakObserved').innerText(),/Prognoz: 0 soat · Haqiqiy: 1 soat · To‘g‘ri: 0 · O‘tkazib yuborilgan: 1 \(18:00\) · Noto‘g‘ri ogohlantirish: 0/)
  assert.deepEqual(await downloadRows(page,'#export'),before)
  await page.locator('#ceiling').fill('50000')
  assert.match(await page.locator('#peakObserved').innerText(),/Prognoz: 0 soat · Haqiqiy: 0 soat · To‘g‘ri: 0 · O‘tkazib yuborilgan: 0 · Noto‘g‘ri ogohlantirish: 0/)
  await page.locator('#ceiling').fill('0')
  assert.match(await page.locator('#peakObserved').innerText(),/Prognoz: 24 soat · Haqiqiy: 24 soat · To‘g‘ri: 24 · O‘tkazib yuborilgan: 0 · Noto‘g‘ri ogohlantirish: 0/)
  const peaks=await downloadRows(page,'#peakCSV')
  assert.deepEqual(peaks,before.map(row=>({...row,limit:'0',excess:row.forecast})))
 }
 await page.selectOption('#forecastMethod','weekly')
 await page.locator('#date').fill('2017-12-03')
 await page.locator('#ceiling').fill('30000')
 assert.match(await page.locator('#peakObserved').innerText(),/Prognoz: 8 soat · Haqiqiy: 6 soat · To‘g‘ri: 6 · O‘tkazib yuborilgan: 0 · Noto‘g‘ri ogohlantirish: 2/)
 await page.locator('#ceiling').fill('')
 assert.equal(await page.locator('#peakObserved').innerText(),'')
 await page.locator('#ceiling').fill('-1')
 assert.equal(await page.locator('#peakObserved').innerText(),'')
 console.log('Browser: exact threshold and CSV precision/provenance, historical pinned model replay, weekly CSV upload/download, invalid gap and reset passed')
}finally{
 await browser?.close()
 server.kill()
}
