'use client'

import { useMemo } from 'react'
import { Activity, BarChart3, Clock3 } from 'lucide-react'
import { TFS, TF_LABEL, type Tf } from '@/lib/xau/constants'
import type { EngineSnapshot } from '@/lib/xau/engine'
import { killzone, volumeProfile } from '@/lib/xau/quant'
import { px } from '@/lib/xau/format'
import { Panel } from './panel'

export function QuantDesk({ s }: { s: EngineSnapshot | null }) {
  const profile = useMemo(() => s ? volumeProfile(s.bars['1m'], s.nowSyncedMs) : null, [s])
  const max = profile ? Math.max(...profile.bins.map(b => b.volume), 1) : 1
  const history = s?.history ?? []
  const mean = history.length ? history.reduce((n, h) => n + h.r_multiple, 0) / history.length : null
  const wins = history.filter(h => h.r_multiple > 0).length
  const sessions = ['London open', 'London / New York overlap', 'Outside windows'].map(name => {
    const rows = history.filter(h => (killzone(h.signal.locked_at_ms) ?? 'Outside windows') === name)
    return { name, count: rows.length, mean: rows.length ? rows.reduce((sum, h) => sum + h.r_multiple, 0) / rows.length : null }
  })
  return <div className="flex flex-col gap-4">
    <Panel title="8-timeframe regime & market structure" icon={<Activity className="size-3.5" />} action={<span className="text-[9px] text-muted-foreground">CONFIRMED CANDLES</span>}>
      <div className="overflow-x-auto"><table className="w-full text-left text-[10px]"><caption className="sr-only">Quant regime and structure by timeframe</caption><thead className="text-muted-foreground"><tr className="border-b border-border">{['TF', 'ADX 14', '+DI / −DI', 'CHOP 14', 'VOL Z', 'STRUCTURE', 'BULL OB', 'BEAR OB'].map(x => <th key={x} className="px-3 py-2 font-normal">{x}</th>)}</tr></thead><tbody>{TFS.map(tf => { const q = s?.quant[tf]; return <tr key={tf} className="border-b border-border/60 font-mono last:border-0"><th scope="row" className="px-3 py-2 text-primary">{TF_LABEL[tf]}</th>{q?.ready ? <><td className="px-3 py-2">{q.adx.toFixed(1)}</td><td className="px-3 py-2">{q.plusDi.toFixed(1)} / {q.minusDi.toFixed(1)}</td><td className="px-3 py-2">{q.chop.toFixed(1)}</td><td className="px-3 py-2">{q.volatilityZ.toFixed(2)}</td><td className="px-3 py-2">{q.structure}</td><td className="px-3 py-2">{q.bullBlock ? `${px(q.bullBlock.bottom)}–${px(q.bullBlock.top)}` : '—'}</td><td className="px-3 py-2">{q.bearBlock ? `${px(q.bearBlock.bottom)}–${px(q.bearBlock.top)}` : '—'}</td></> : <td colSpan={7} className="px-3 py-2 text-muted-foreground">Waiting for confirmed data</td>}</tr> })}</tbody></table></div>
      <p className="border-t border-border px-4 py-2 text-[10px] text-muted-foreground">Order blocks and structure are candle-derived heuristics; they do not identify institutional orders.</p>
    </Panel>
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="UTC intraday volume profile" icon={<BarChart3 className="size-3.5" />} action={<span className="text-[9px] text-muted-foreground">70% VALUE AREA</span>}>
        {profile ? <div className="flex flex-col gap-2 p-4"><div className="flex flex-wrap justify-between gap-3 font-mono text-[10px]"><span>VAL <b className="text-primary">{px(profile.val)}</b></span><span>VPOC <b className="text-primary">{px(profile.vpoc)}</b></span><span>VAH <b className="text-primary">{px(profile.vah)}</b></span></div><ol aria-label="Volume by estimated price bucket" className="flex flex-col gap-0.5">{[...profile.bins].reverse().map((bin, i) => <li key={i} className="flex items-center gap-2 text-[9px]"><span className="w-16 text-right font-mono text-muted-foreground">{px(bin.price, 1)}</span><span className="h-1.5 flex-1 rounded bg-muted"><span className="block h-full rounded bg-primary/70" style={{ width: `${bin.volume / max * 100}%` }} /></span></li>)}</ol><p className="text-[9px] leading-relaxed text-muted-foreground">Estimated from 1-minute candle volume assigned to typical price, not trade-by-price. {profile.complete ? 'Loaded data covers the UTC session so far.' : 'Partial session: missing one or more minutes since 00:00 UTC.'}</p></div> : <p className="p-4 text-xs text-muted-foreground">Waiting for today&apos;s 1-minute candles.</p>}
      </Panel>
      <Panel title="Session edge & expectancy" icon={<Clock3 className="size-3.5" />}>
        <div className="flex flex-col gap-4 p-4"><div><p className="text-[9px] tracking-wider text-muted-foreground">CURRENT UTC KILLZONE</p><p className="mt-1 text-sm text-primary">{s ? killzone(s.nowSyncedMs) ?? 'Outside defined windows' : 'Waiting for clock'}</p><p className="mt-1 text-[10px] text-muted-foreground">London 07:00–10:00 · overlap 12:00–16:00 UTC</p></div><div className="grid grid-cols-3 gap-2 border-t border-border pt-4"><div><p className="text-[9px] text-muted-foreground">RESOLVED</p><p className="font-mono text-lg">{history.length}</p></div><div><p className="text-[9px] text-muted-foreground">POSITIVE R</p><p className="font-mono text-lg">{history.length ? `${(wins / history.length * 100).toFixed(0)}%` : '—'}</p></div><div><p className="text-[9px] text-muted-foreground">MEAN R</p><p className="font-mono text-lg">{mean === null ? '—' : `${mean.toFixed(2)}R`}</p></div></div><div className="flex flex-col gap-2 border-t border-border pt-3">{sessions.map(session => <div key={session.name} className="flex justify-between gap-3 text-[10px]"><span className="text-muted-foreground">{session.name}</span><span className="font-mono">{session.count} signals · {session.mean === null ? '—' : `${session.mean.toFixed(2)}R avg`}</span></div>)}</div><p className="text-[10px] leading-relaxed text-muted-foreground">Descriptive results grouped by lock time from the last {history.length} recorded signals, not a backtest or forecast. Excludes fees and slippage.</p></div>
      </Panel>
    </div>
  </div>
}

export function APlusRadar({ s, onSelect }: { s: EngineSnapshot | null; onSelect: (tf: Tf) => void }) {
  const cards = s ? TFS.map(tf => s.cards[tf]).filter(c => c.is_locked ? c.locked_signal?.grade === 'A+' : c.candidate_grade === 'A+').sort((a, b) => Number(b.is_locked) - Number(a.is_locked) || b.gates_passed - a.gates_passed || b.closed_agreement_pct - a.closed_agreement_pct) : []
  const best = cards[0]
  return <section aria-label="A plus scalp radar" className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-md border border-primary/30 bg-primary/5 px-4 py-3"><div className="flex items-center gap-2"><span className="size-2 rounded-full bg-primary" /><span className="text-[10px] font-semibold tracking-wider text-primary">A+ SCALP RADAR</span></div><span className="text-[10px] text-muted-foreground">{s ? killzone(s.nowSyncedMs) ?? 'Outside killzone' : 'Clock syncing'}</span>{best ? <button className="ml-auto text-left font-mono text-[10px] text-foreground hover:text-primary" onClick={() => onSelect(best.tf)}>{TF_LABEL[best.tf]} · {best.locked_signal?.direction ?? best.closed_dir} · {best.is_locked ? 'LOCKED' : `${best.gates_passed}/10 GATES`} · {best.closed_agreement_pct.toFixed(1)}% ↗</button> : <span className="ml-auto text-[10px] text-muted-foreground">No active or qualifying A+ candidate</span>}</section>
}
