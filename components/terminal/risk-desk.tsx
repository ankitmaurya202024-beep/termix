'use client'

import { useState } from 'react'
import type { ScalpCard } from '@/lib/xau/types'
import type { StrategySettings } from '@/lib/xau/quant'
import { TF_LABEL } from '@/lib/xau/constants'

export function RiskDesk({ card, strategy, ctVal }: { card: ScalpCard; strategy: StrategySettings; ctVal: number }) {
  const [message, setMessage] = useState('')
  const sig = card.locked_signal, preview = card.preview
  const entry = sig?.entry_price ?? preview?.entry, sl = sig?.initial_sl ?? preview?.sl, tp1 = sig?.tp1_price ?? preview?.tp1, tp3 = sig?.tp3_price ?? preview?.tp3
  if (!entry || !sl || !tp1 || !tp3 || entry === sl) return null
  const risk = strategy.equity * strategy.riskPct / 100
  const rawQty = risk / Math.abs(entry - sl)
  const contracts = ctVal > 0 ? Math.floor(rawQty / ctVal) : null
  const qty = contracts === null ? rawQty : contracts * ctVal
  const p1 = Math.abs(tp1 - entry) * qty, p3 = Math.abs(tp3 - entry) * qty
  const copy = async () => {
    const text = `XAU-USDT-SWAP ${TF_LABEL[card.tf]} ${sig?.direction ?? card.closed_dir} ${sig ? 'LOCKED' : 'PREVIEW'}\nEntry ${entry} | Stop ${sl}\nTP1 ${tp1} | TP3 ${tp3}\nRisk $${risk.toFixed(2)} | Qty ${qty.toFixed(4)} XAU | Contracts ${contracts ?? 'unavailable'}\nIllustrative only; verify lot size, fees and slippage.`
    try { await navigator.clipboard.writeText(text); setMessage('Copied') } catch { setMessage('Copy unavailable') }
  }
  return <div className="flex flex-col gap-1.5 border-t border-border pt-2 text-[9px]"><div className="flex items-center justify-between"><span className="tracking-wider text-muted-foreground">RISK DESK · {sig ? 'LOCKED' : 'PREVIEW'}</span><button type="button" onClick={copy} className="text-primary hover:underline">Copy trade ticket</button></div><div className="flex flex-wrap gap-x-3 gap-y-1 font-mono"><span>Qty {qty.toFixed(4)} XAU</span><span>{contracts === null ? 'Contracts —' : `${contracts} contracts`}</span><span>TP1 +${p1.toFixed(2)}</span><span>TP3 +${p3.toFixed(2)}</span></div><div className="text-muted-foreground">Gross estimates · verify OKX lot size{message && ` · ${message}`}</div></div>
}
