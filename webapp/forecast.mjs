import {score} from './tools.js'

const hour = 3600000

// Each forecast is issued at UTC midnight, with only the previous 14 days.
export function nextDay(model, t, history) {
  if (history.length !== 336 || !Number.isFinite(t) || t % (24 * hour) ||
      !history.every(x => Number.isFinite(x) && x >= 0)) {
    throw Error('336 ta soatlik qiymat va kun boshi kerak.')
  }
  const date = new Date(t)
  const weekly = history.slice(168, 192)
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
