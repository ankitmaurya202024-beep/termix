import type { XBar } from './types'

export type OrderBlock = { side: 'BULL' | 'BEAR'; top: number; bottom: number; ts: number }
export type QuantState = { ready: boolean; adx: number; plusDi: number; minusDi: number; chop: number; volatilityZ: number; structure: 'BULL BOS' | 'BEAR BOS' | 'BULL CHoCH' | 'BEAR CHoCH' | 'NEUTRAL'; bullBlock: OrderBlock | null; bearBlock: OrderBlock | null }
export type StrategySettings = { strictness: 'sniper' | 'institutional' | 'standard'; killzoneOnly: boolean; agreementOffset: number; equity: number; riskPct: number; sound: boolean }
export const DEFAULT_STRATEGY: StrategySettings = { strictness: 'standard', killzoneOnly: false, agreementOffset: 0, equity: 10000, riskPct: 1, sound: false }
export const emptyQuant = (): QuantState => ({ ready: false, adx: 0, plusDi: 0, minusDi: 0, chop: 0, volatilityZ: 0, structure: 'NEUTRAL', bullBlock: null, bearBlock: null })
export function killzone(now: number) {
  const hour = new Date(now).getUTCHours()
  return hour >= 7 && hour < 10 ? 'London open' : hour >= 12 && hour < 16 ? 'London / New York overlap' : null
}

// These are candle-derived heuristics, not evidence of institutional orders.
export function computeQuant(input: XBar[]): QuantState {
  const bars = input.filter(b => b.is_closed)
  if (bars.length < 50) return emptyQuant()
  const n = 14
  const tr: number[] = [], plus: number[] = [], minus: number[] = []
  for (let i = 1; i < bars.length; i++) {
    const b = bars[i], p = bars[i - 1], up = b.high - p.high, down = p.low - b.low
    tr.push(Math.max(b.high - b.low, Math.abs(b.high - p.close), Math.abs(b.low - p.close)))
    plus.push(up > down && up > 0 ? up : 0); minus.push(down > up && down > 0 ? down : 0)
  }
  let atr = tr.slice(0, n).reduce((a, b) => a + b, 0), pdm = plus.slice(0, n).reduce((a, b) => a + b, 0), mdm = minus.slice(0, n).reduce((a, b) => a + b, 0)
  let plusDi = 0, minusDi = 0, adx = 0
  const dxs: number[] = []
  for (let i = n - 1; i < tr.length; i++) {
    if (i >= n) { atr = atr - atr / n + tr[i]; pdm = pdm - pdm / n + plus[i]; mdm = mdm - mdm / n + minus[i] }
    plusDi = atr ? 100 * pdm / atr : 0; minusDi = atr ? 100 * mdm / atr : 0
    const dx = plusDi + minusDi ? 100 * Math.abs(plusDi - minusDi) / (plusDi + minusDi) : 0
    dxs.push(dx)
    if (dxs.length === n) adx = dxs.reduce((a, b) => a + b, 0) / n
    else if (dxs.length > n) adx = (adx * (n - 1) + dx) / n
  }
  const recent = bars.slice(-n), hi = Math.max(...recent.map(b => b.high)), lo = Math.min(...recent.map(b => b.low))
  const sumTr = tr.slice(-n).reduce((a, b) => a + b, 0)
  const chop = hi > lo && sumTr > 0 ? 100 * Math.log10(sumTr / (hi - lo)) / Math.log10(n) : 100
  const ranges = tr.slice(-50), mean = ranges.reduce((a, b) => a + b, 0) / ranges.length
  const sd = Math.sqrt(ranges.reduce((s, x) => s + (x - mean) ** 2, 0) / ranges.length)
  const volatilityZ = sd ? (tr.at(-1)! - mean) / sd : 0
  let lastHigh: number | null = null, lastLow: number | null = null, trend = 0
  let structure: QuantState['structure'] = 'NEUTRAL'
  let bullBlock: OrderBlock | null = null, bearBlock: OrderBlock | null = null
  const start = Math.max(1, bars.length - 120)
  for (let i = start; i < bars.length; i++) {
    if (i >= 2 && bars[i - 1].high > bars[i - 2].high && bars[i - 1].high > bars[i].high) lastHigh = bars[i - 1].high
    if (i >= 2 && bars[i - 1].low < bars[i - 2].low && bars[i - 1].low < bars[i].low) lastLow = bars[i - 1].low
    const b = bars[i]
    if (bullBlock && b.low <= bullBlock.bottom) bullBlock = null
    if (bearBlock && b.high >= bearBlock.top) bearBlock = null
    const bullBreak = lastHigh !== null && b.close > lastHigh && bars[i - 1].close <= lastHigh
    const bearBreak = lastLow !== null && b.close < lastLow && bars[i - 1].close >= lastLow
    if (bullBreak || bearBreak) {
      const next = bullBreak ? 1 : -1
      structure = `${next === 1 ? 'BULL' : 'BEAR'} ${trend && trend !== next ? 'CHoCH' : 'BOS'}` as QuantState['structure']
      trend = next
      for (let j = i - 1; j >= Math.max(start, i - 8); j--) {
        const x = bars[j]
        if ((next === 1 && x.close < x.open) || (next === -1 && x.close > x.open)) {
          const block: OrderBlock = { side: next === 1 ? 'BULL' : 'BEAR', top: x.high, bottom: x.low, ts: x.ts }
          const later = bars.slice(j + 1, i + 1)
          if (next === 1 && later.every(y => y.low > block.bottom)) bullBlock = block
          if (next === -1 && later.every(y => y.high < block.top)) bearBlock = block
          break
        }
      }
    }
  }
  return { ready: true, adx, plusDi, minusDi, chop, volatilityZ, structure, bullBlock, bearBlock }
}

export function volumeProfile(bars: XBar[], now: number) {
  const start = Math.floor(now / 86400000) * 86400000
  const today = bars.filter(b => b.ts >= start && b.ts <= now && b.volume > 0)
  if (!today.length) return null
  const low = Math.min(...today.map(b => b.low)), high = Math.max(...today.map(b => b.high)), width = Math.max((high - low) / 24, 0.01)
  const bins = Array.from({ length: 24 }, (_, i) => ({ price: low + (i + 0.5) * width, volume: 0 }))
  for (const b of today) bins[Math.min(23, Math.floor(((b.high + b.low + b.close) / 3 - low) / width))].volume += b.volume
  let poc = bins.reduce((best, bin, i) => bin.volume > bins[best].volume ? i : best, 0), left = poc, right = poc, included = bins[poc].volume
  const total = bins.reduce((s, b) => s + b.volume, 0)
  while (included < total * .7 && (left > 0 || right < bins.length - 1)) {
    if (right < bins.length - 1 && (left === 0 || bins[right + 1].volume >= bins[left - 1].volume)) included += bins[++right].volume
    else included += bins[--left].volume
  }
  return { bins, vpoc: bins[poc].price, val: low + left * width, vah: low + (right + 1) * width, complete: today[0].ts <= start && today[today.length - 1].ts >= Math.floor(now / 60000) * 60000 - 60000 && today.every((b, i) => i === 0 || b.ts - today[i - 1].ts <= 60000) }
}
