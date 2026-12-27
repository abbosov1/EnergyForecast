import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'

const port=18919
const server=spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1','--directory','webapp'],{stdio:'ignore'})
let browser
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
 console.log('Browser: historical blend, weekly CSV upload/download, invalid gap and reset passed')
}finally{
 await browser?.close()
 server.kill()
}
