import {$,html,plot,table,action,load,readCSV,stat,notice,n,csv} from './tools.js'
import {nextDay,replay,weeklyNextDay,parseHourlyHistory,observedThresholdComparison} from './forecast.mjs'
const models=await load('model.json')
const hour=36e5,day=hour*24,date=t=>new Date(t).toISOString().slice(0,10),start=Date.parse(models[0].start.slice(0,10)+'T00:00:00Z'),hours=Array.from({length:24},(_,i)=>String(i).padStart(2,'0')+':00')
html('#work',`<div class="panel stack"><div class="between"><h2>Bir kunlik prognoz</h2><button class="light sm" id="export">24 soat · CSV ↓</button></div>
<div class="fields"><label>Tetuan · hudud<select id="zone"><option value="0">1-hudud</option><option value="1">2-hudud</option><option value="2">3-hudud</option></select></label><label>Sinov sanasi<input type="date" id="date" min="${date(start)}" max="${date(start+27*day)}" value="${date(start+27*day)}"></label></div>
<label>Prognoz usuli<select id="forecastMethod"><option value="tree">Daraxtlar</option><option value="blend">Aralash · 50% daraxtlar + 50% o‘tgan hafta</option><option value="weekly">O‘tgan hafta</option></select></label>
<div id="plot" class="stack"></div></div>
<div class="panel stack"><div class="between"><h2>O‘z qatoringiz bilan sinang</h2><button class="light sm" id="example">14 kunlik CSV namunasi</button></div>
<small>Kamida 336 ta ketma-ket soat. Birinchi qator 00:00 da, oxirgisi 23:00 da. Ustunlar <code>time,load</code>. <code>time</code> — o‘lchangan soatning UTC bo‘yicha boshlanishi: <code>2026-12-15 00:00</code> 00:00–01:00 UTC oralig‘ini bildiradi. Agar manba soat oxirini ko‘rsatsa, manba hujjatidagi vaqt zonasi bo‘yicha UTC ga o‘tkazing, so‘ng 1 soat ayiring; to‘liq UTC kunlarini shundan keyin tanlang. Ilova bu farqni aniqlamaydi va vaqtni o‘zi siljitmaydi. Yuklangan qator uchun tanlangan hudud modeli ishlatilmaydi: shu qatorning bir hafta oldingi qiymatlari olinadi. Mahalliy model qayta o‘qitilmaydi. Tetuan namunasi faqat CSV tuzilmasini ko‘rsatadi; tarixiy vaqt zonasi tasdiqlanmagan.</small>
<div class="fields"><label>Soatlik talab<input type="file" id="file" accept=".csv"></label><button class="light" id="clear">Tarixiy sinovga qaytish</button></div></div>
<details><summary>Soatlik jadval</summary><div id="rows"></div></details><div class="panel"><h2>28 kunlik test · o‘rtacha mutlaq xato</h2><div id="bench"></div></div>`)
const methods={tree:'Daraxtlar',weekly:'O‘tgan hafta',blend:'Aralash'}
html('#bench',table(['Hudud','Daraxtlar','Haftalik','Aralash 50/50'],models.map((model,i)=>{
 const {tree, weekly, blend}=replay(model)
 return [i+1,n(tree),n(weekly),n(blend)]
}))+'<small>Har kuni oldingi 336 soat bilan qayta hisoblandi. Aralash usul shu tarixda solishtirildi. Yangi davrda alohida sinash kerak.</small>')
let custom=null,values=[],uploadVersion=0,savedMethod='tree'

$('#plot').insertAdjacentHTML('afterend',`<div class="stack"><label>Quvvat chegarasi · talab bilan bir xil birlikda<input id="ceiling" type="number" min="0" step="any" placeholder="Masalan, 30000"></label><small>Jadval va grafikda sonlar yaxlitlanadi; chegara hisobi va CSV to‘liq hisob qiymatlaridan foydalanadi.</small><output id="peakHours" aria-live="polite"></output><output id="peakObserved" aria-live="polite"></output><button class="compact" id="peakCSV" disabled>Chegaradan oshgan soatlar · CSV</button></div>`)
function limits(){
 const c=$('#ceiling'),rows=c.value&&c.checkValidity()?values.filter(r=>r.forecast>c.valueAsNumber):[]
 $('#peakHours').textContent=!values.length?'':c.validity.badInput||!c.checkValidity()?'Manfiy bo‘lmagan qiymat kiriting.':!c.value?'Chegarani kiriting. Har bir soat prognozi bilan solishtiriladi.':rows.length?`${rows.length} soat · Eng katta ortiqcha talab ≈ ${Number((Math.max(...rows.map(r=>r.forecast))-c.valueAsNumber).toPrecision(8))} · ${rows.map(r=>r.time.slice(11)).join(', ')}`:'Prognozda chegara oshmaydi.'
 const observed=values.length&&c.value&&c.checkValidity()?observedThresholdComparison(values,c.valueAsNumber):null
 $('#peakObserved').textContent=!values.length||!c.value||!c.checkValidity()?'':observed?`Tarixiy taqqoslash · Prognoz: ${observed.predicted} soat · Haqiqiy: ${observed.observed} soat · To‘g‘ri: ${observed.confirmed} · O‘tkazib yuborilgan: ${observed.missed.length}${observed.missed.length?' ('+observed.missed.join(', ')+')':''} · Noto‘g‘ri ogohlantirish: ${observed.falseAlerts}`:'Haqiqiy keyingi kun talabi mavjud emas; faqat nuqtaviy prognoz, kafolat emas.'
 $('#peakCSV').disabled=!rows.length
 $('#peakCSV').onclick=()=>csv('peak.csv',rows.map(r=>({...r,limit:c.valueAsNumber,excess:r.forecast-c.valueAsNumber})))
}
$('#ceiling').oninput=limits

const zone=()=>models[+$('#zone').value]
function render(){
 const model=zone(),t=custom?.time??$('#date').valueAsNumber
 if(!Number.isFinite(t)||(!custom&&!$('#date').checkValidity())){html('#plot','Sinov oralig‘ida sana tanlang.');values=[];limits();html('#rows','');$('#export').disabled=true;return}
 $('#export').disabled=false
 const idx=336+(t-start)/hour,h=custom?.history||model.history.slice(idx-336,idx)
 const actual=custom?null:model.history.slice(idx,idx+24)
 const method=custom?'weekly':$('#forecastMethod').value, forecasts=custom?{weekly:weeklyNextDay(t,h)}:nextDay(model,t,h),pred=forecasts[method]
 const last=forecasts.weekly,peak=Math.max(...pred),series=[[methods[method],pred,'#1559ad']]
 if(method!=='weekly')series.push(['Bir hafta oldin',last,'#8595a6'])
 if(actual)series.push(['Haqiqiy talab',actual,'#cb5718'])
 const mae=actual&&actual.reduce((s,x,i)=>s+Math.abs(x-pred[i]),0)/24
 html('#plot',`<div class="grid3">${stat('Eng yuqori talab',n(peak,0))+stat('Cho‘qqi vaqti',hours[pred.indexOf(peak)])+stat(actual?'Shu kun MAE':'O‘rtacha talab',n(mae??pred.reduce((s,x)=>s+x/24,0),1))}</div><b>${date(t)} · ${custom?'Yuklangan qator · haftalik sodda prognoz (mahalliy model emas)':'Tarixiy sinov'}</b>`+plot(series,hours.map((h,i)=>i%4?'':h)))
 // Keep original numeric precision for decisions and machine-readable downloads.
 const source=custom?'uploaded_csv':`tetouan_history_zone_${Number($('#zone').value)+1}`
 values=hours.map((s,i)=>({time:date(t)+' '+s,method,forecast:pred[i],previous_week:last[i],actual:actual?actual[i]:'',source}))
 limits()
 html('#rows',table(['Soat','Usul','Prognoz','O‘tgan hafta','Haqiqiy','Manba'],values.map(x=>[x.time,x.method,+x.forecast.toFixed(2),+x.previous_week.toFixed(2),x.actual===''?'':+x.actual.toFixed(2),x.source])))
}
$('#forecastMethod').onchange=render;$('#zone').onchange=render;$('#date').onchange=render
$('#export').onclick=()=>csv('forecast.csv',values)
$('#example').onclick=()=>csv('history.csv',zone().history.slice(0,336).map((x,i)=>({time:date(start+(i-336)*hour)+' '+hours[i%24],load:x})))
function resetCustom(){
 if(custom)$('#forecastMethod').value=savedMethod
 custom=null
 $('#date').disabled=false;$('#zone').disabled=false;$('#forecastMethod').disabled=false
}
$('#clear').onclick=()=>{++uploadVersion;resetCustom();$('#file').value='';notice('');render()}
$('#file').onchange=action(async e=>{
 const version=++uploadVersion
 resetCustom();render()
 try {
   const r=await readCSV(e.target.files[0],50000)
   if(version!==uploadVersion)return
   const parsed=parseHourlyHistory(r)
   savedMethod=$('#forecastMethod').value
   custom=parsed
   $('#date').disabled=true;$('#zone').disabled=true;$('#forecastMethod').value='weekly';$('#forecastMethod').disabled=true
   render();notice('Oxirgi 336 soat asosida haftalik sodda prognoz tayyor. Mahalliy model emas.')
 } catch(error) {
   if(version!==uploadVersion)return
   throw error
 }
})
render()
