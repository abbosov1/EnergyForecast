import {score} from './tools.js'

const hour = 3600000

const day = 24 * hour

// Uploaded demand histories are not guaranteed to belong to a trained feeder.
export function weeklyNextDay(t, history) {
  if (!Array.isArray(history) || history.length !== 336 || !Number.isFinite(t) ||
      t % day || !history.every(x => Number.isFinite(x) && x >= 0 && x <= Number.MAX_SAFE_INTEGER)) {
    throw Error('336 ta soatlik qiymat va kun boshi kerak.')
  }
  return history.slice(168, 192)
}

export function parseHourlyHistory(rows) {
  if (!Array.isArray(rows) || rows.length < 336) throw Error('Kamida 336 soat kerak')
  let prev
  const history=rows.map(({time,load},i)=>{
    const t=typeof time==='string'?Date.parse(time.replace(' ','T')+'Z'):NaN
    // Demand CSV is decimal, not JavaScript literal syntax (0x..., 0b..., 0o...).
    const token=typeof load==='string'?load.trim():''
    const decimal=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(token)
    const value=decimal?Number(token):NaN
    // A nonzero mantissa rounded down to zero is not an observed zero load.
    const underflow=value===0&&/[1-9]/.test(token.split(/[eE]/,1)[0])
    if(!/^\d{4}-\d\d-\d\d[ T]\d\d:00(:00)?$/.test(time)||
       !Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==time.slice(0,10)||
       (!i?t%day!==0:t-prev!==hour)||!Number.isFinite(value)||value<0||value>Number.MAX_SAFE_INTEGER||underflow)
      throw Error((i+1)+'-qator · sana, ketma-ketlik yoki qiymatni tekshiring')
    prev=t;return value
  })
  if((prev+hour)%day!==0)throw Error('Oxirgi soat 23:00 bo‘lishi kerak')
  return {time:prev+hour,history:history.slice(-336)}
}

// Each forecast is issued at UTC midnight, with only the previous 14 days.
export function nextDay(model, t, history) {
  const weekly = weeklyNextDay(t, history)
  const date = new Date(t)
  const tree = weekly.map((week, i) => {
    // shift(24).rolling(168) ends at the same hour yesterday, inclusive.
    const mean = history.slice(145+i, 313+i).reduce((sum, x) => sum+x, 0)/168
    return score(model, [i, (date.getUTCDay()+6)%7, date.getUTCMonth()+1,
      history[312+i], week, history[i], mean])
  })
  const blend = tree.map((value,i) => (value + weekly[i])/2)
  return {tree, weekly, blend}
}

export function replay(model) {
  const start = Date.parse(model.start.slice(0,10)+'T00:00:00Z')
  const errors = {tree:0, weekly:0, blend:0}
  const hours = model.history.length - 336
  if (hours <= 0 || hours % 24) throw Error('Sinov uchun to‘liq kun kerak.')
  for (let offset=0; offset<hours; offset+=24) {
    const pred = nextDay(model, start+offset*hour, model.history.slice(offset, offset+336))
    for (const method of Object.keys(errors)) {
      for (let h=0; h<24; h++) {
        errors[method] += Math.abs(model.history[336+offset+h] - pred[method][h])
      }
    }
  }
  return Object.fromEntries(Object.entries(errors).map(([k,v]) => [k, v/hours]))
}


// Historical observed outcomes are separate from prospective point forecasts.
// Return null for absent/invalid labels, never an invented zero-event result.
export function observedThresholdComparison(rows, limit) {
  if (!Array.isArray(rows) || rows.length !== 24 || !Number.isFinite(limit) || limit < 0) return null
  const day = typeof rows[0]?.time === 'string' ? rows[0].time.slice(0,10) : ''
  if (!/^\d{4}-\d\d-\d\d$/.test(day) || rows.some((r,i)=>
      r?.time !== day+' '+String(i).padStart(2,'0')+':00' ||
      !Number.isFinite(r.actual) || !Number.isFinite(r.forecast))) return null
  let predicted=0, observed=0, confirmed=0, falseAlerts=0
  const missed=[]
  for (const r of rows) {
    const p=r.forecast>limit, a=r.actual>limit
    if(p)predicted++
    if(a)observed++
    if(p&&a)confirmed++
    if(p&&!a)falseAlerts++
    if(!p&&a)missed.push(r.time.slice(11))
  }
  return {predicted, observed, confirmed, falseAlerts, missed}
}
