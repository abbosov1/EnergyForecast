import {$,html,score,plot,table,action,load,readCSV,stat,notice,n,csv,pct} from './tools.js'
const models=await load('model.json'),rep=await load('report.json')
const hour=36e5,day=hour*24,date=t=>new Date(t).toISOString().slice(0,10),start=Date.parse(models[0].start.slice(0,10)+'T00:00:00Z'),hours=Array.from({length:24},(_,i)=>String(i).padStart(2,'0')+':00')
html('#work',`<div class="panel stack"><div class="between"><h2>Bir kunlik prognoz</h2><button class="light sm" id="export">24 soat · CSV ↓</button></div>
<div class="fields"><label>Tetuan · hudud<select id="zone"><option value="0">1-hudud</option><option value="1">2-hudud</option><option value="2">3-hudud</option></select></label><label>Sinov sanasi<input type="date" id="date" min="${date(start)}" max="${date(start+27*day)}" value="${date(start+27*day)}"></label></div>
<div id="plot" class="stack"></div></div>
<div class="panel stack"><div class="between"><h2>O‘z qatoringiz bilan sinang</h2><button class="light sm" id="example">14 kunlik CSV namunasi</button></div>
<small>Kamida 336 ta ketma-ket soat. Birinchi qator 00:00 da, oxirgisi 23:00 da. Ustunlar <code>time,load</code>. Qiymatlar tanlangan hudud o‘lchoviga mos bo‘lsin. Model qayta o‘qitilmaydi.</small>
<div class="fields"><label>Soatlik talab<input type="file" id="file" accept=".csv"></label><button class="light" id="clear">Tarixiy sinovga qaytish</button></div></div>
<details><summary>Soatlik jadval</summary><div id="rows"></div></details><div class="panel"><h2>28 kunlik test · o‘rtacha mutlaq xato</h2><div id="bench"></div></div>`)
html('#bench',table(['Hudud','Model MAE','Haftalik MAE','Model MAPE'],rep.zones.map(x=>[x.zone,n(x.mae),n(x.baseline_mae),pct(x.mape,2)])))
let custom=null,values=[]

$('#plot').insertAdjacentHTML('afterend',`<div class="stack"><label>Quvvat chegarasi · talab bilan bir xil birlikda<input id="ceiling" type="number" min="0" step="any" placeholder="Masalan, 30000"></label><output id="peakHours" aria-live="polite"></output><button class="compact" id="peakCSV" disabled>Chegaradan oshgan soatlar · CSV</button></div>`)
function limits(){
 const c=$('#ceiling'),rows=c.value&&c.checkValidity()?values.filter(r=>r.forecast>c.valueAsNumber):[]
 $('#peakHours').textContent=!values.length?'':c.validity.badInput||!c.checkValidity()?'Manfiy bo‘lmagan qiymat kiriting.':!c.value?'Chegarani kiriting. Har bir soat prognozi bilan solishtiriladi.':rows.length?`${rows.length} soat · Eng katta ortiqcha talab ${n(Math.max(...rows.map(r=>r.forecast))-c.valueAsNumber)} · ${rows.map(r=>r.time.slice(11)).join(', ')}`:'Prognozda chegara oshmaydi.'
 $('#peakCSV').disabled=!rows.length
 $('#peakCSV').onclick=()=>csv('peak.csv',rows.map(r=>({...r,limit:c.valueAsNumber,excess:+(r.forecast-c.valueAsNumber).toFixed(2)})))
}
$('#ceiling').oninput=limits

const zone=()=>models[+$('#zone').value]
function render(){
 const model=zone(),t=custom?.time??$('#date').valueAsNumber
 if(!Number.isFinite(t)||(!custom&&!$('#date').checkValidity())){html('#plot','Sinov oralig‘ida sana tanlang.');values=[];limits();html('#rows','');$('#export').disabled=true;return}
 $('#export').disabled=false
 const idx=336+(t-start)/hour,h=custom?.history||model.history.slice(idx-336,idx)
 const dt=new Date(t),actual=custom?null:model.history.slice(idx,idx+24)
 const pred=hours.map((_,i)=>score(model,[i,(dt.getUTCDay()+6)%7,dt.getUTCMonth()+1,h[312+i],h[168+i],h[i],h.slice(145+i,313+i).reduce((s,x)=>s+x,0)/168]))
 const last=h.slice(168,192),peak=Math.max(...pred),series=[['Model',pred,'#1559ad'],['Bir hafta oldin',last,'#8595a6']]
 if(actual)series.push(['Haqiqiy talab',actual,'#cb5718'])
 const mae=actual&&actual.reduce((s,x,i)=>s+Math.abs(x-pred[i]),0)/24
 html('#plot',`<div class="grid3">${stat('Eng yuqori talab',n(peak,0))+stat('Cho‘qqi vaqti',hours[pred.indexOf(peak)])+stat(actual?'Shu kun MAE':'O‘rtacha talab',n(mae??pred.reduce((s,x)=>s+x,0)/24,1))}</div><b>${date(t)} · ${custom?'Yuklangan qator bo‘yicha':'Tarixiy sinov'}</b>`+plot(series,hours.map((h,i)=>i%4?'':h)))
 values=hours.map((s,i)=>({time:date(t)+' '+s,forecast:+pred[i].toFixed(2),previous_week:+last[i].toFixed(2),actual:actual?+actual[i].toFixed(2):''}))
 limits()
 html('#rows',table(['Soat','Model','O‘tgan hafta','Haqiqiy'],values.map(x=>Object.values(x))))
}
$('#zone').onchange=render;$('#date').onchange=render
$('#export').onclick=()=>csv('forecast.csv',values)
$('#example').onclick=()=>csv('history.csv',zone().history.slice(0,336).map((x,i)=>({time:date(start+(i-336)*hour)+' '+hours[i%24],load:x})))
$('#clear').onclick=()=>{custom=null;$('#file').value='';$('#date').disabled=false;notice('');render()}
$('#file').onchange=action(async e=>{
 const r=await readCSV(e.target.files[0],50000)
 if(r.length<336)throw Error('Kamida 336 soat kerak')
 let prev
 const history=r.map(({time,load},i)=>{
  const t=Date.parse((time||'').replace(' ','T')+'Z')
  if(!/^\d{4}-\d\d-\d\d[ T]\d\d:00(:00)?$/.test(time)||!Number.isFinite(t)||date(t)!==time.slice(0,10)||(!i?t%day!==0:t-prev!==hour)||!load?.trim()||!Number.isFinite(+load)||+load<0)throw Error((i+1)+'-qator · sana, ketma-ketlik yoki qiymatni tekshiring')
  prev=t;return +load})
 if((prev+hour)%day!==0)throw Error('Oxirgi soat 23:00 bo‘lishi kerak')
 custom={time:prev+hour,history:history.slice(-336)};$('#date').disabled=true;render();notice('Oxirgi 336 soat asosida yangi hisob tayyor.')
})
render()
