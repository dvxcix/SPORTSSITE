'use client'
import { Pressable } from '@/components/ui/Pressable'
import { useEffect, useRef, useState } from 'react'
import { VOLT_EVAL_CASES, VOLT_EVAL_MODES, type VoltEvalMode } from '@/lib/volt/evaluationConfig'
import styles from './pilot.module.css'
type Result = { scenario: string; mode: string; ms: number; answer: string; grade: { passed: boolean }; meter: { cost_usd: number; input_tokens: number; output_tokens: number; usage_details?: { calls: { read: number; input: number }[] } }; error?: string | null }
const labels: Record<VoltEvalMode, string> = { baseline: 'Opus · uncached', opus: 'Opus · cached', sonnet: 'Sonnet · cached', haiku: 'Haiku · cached', database: 'Database cards' }
export function VoltEvaluation({ sparkId, onSettled }: { sparkId: string; onSettled: () => void }) {
  const [results, setResults] = useState<Result[]>([]), [running, setRunning] = useState(false), [error, setError] = useState('')
  const abort = useRef<AbortController | null>(null)
  useEffect(() => () => abort.current?.abort(), [])
  async function run(detailed = false) {
    setRunning(true); setError(''); setResults([])
    const controller = new AbortController(); abort.current = controller
    async function post(url: string, value: unknown) {
      const response = await fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value), signal: controller.signal })
      const data = await response.json(); if (!response.ok) throw new Error(data.error ?? 'Evaluation unavailable'); return data
    }
    try {
      const chatId = crypto.randomUUID(); await post('/api/volt', { action: 'create_chat', id: chatId, sparkId })
      for (const mode of VOLT_EVAL_MODES) for (const scenario of VOLT_EVAL_CASES.filter(id => detailed ? id === 'nfl_research' : id !== 'nfl_research')) {
        if (mode === 'database' && !scenario.endsWith('moneyline')) continue
        const result: Result = await post('/api/volt/evaluate', { id: crypto.randomUUID(), chatId, scenario, mode })
        setResults(rows => [...rows, result])
      }
    } catch (e) { setError(controller.signal.aborted ? 'Stopped. Completed receipts are saved.' : e instanceof Error ? e.message : 'Evaluation failed') }
    finally { setRunning(false); abort.current = null; onSettled() }
  }
  return <section className={styles.evaluation} aria-label="Private cost evaluation">
    <h3>Private evaluation</h3>
    <Pressable className={styles.secondary} disabled={running} onClick={() => void run()}>Run cost and quality comparison</Pressable>
    <Pressable className={styles.inlineAction} disabled={running} onClick={() => void run(true)}>Run detailed NFL comparison</Pressable>
    {running && <Pressable className={styles.inlineAction} onClick={() => abort.current?.abort()}>Stop evaluation</Pressable>}
    {results.length > 0 && <><div className={styles.marketTable}><table><caption className={styles.srOnly}>Measured evaluation results</caption><thead><tr><th>Mode</th><th>Pass</th><th>Cost</th></tr></thead><tbody>{VOLT_EVAL_MODES.map(mode => {
      const rows = results.filter(r => r.mode === mode); if (!rows.length) return null
      return <tr key={mode}><th>{labels[mode]}</th><td>{rows.filter(r => r.grade.passed).length}/{rows.length}</td><td>${rows.reduce((n, r) => n + r.meter.cost_usd, 0).toFixed(4)}</td></tr>
    })}</tbody></table></div><details><summary>Evaluation report</summary><pre className={styles.evalReport}>{JSON.stringify(results, null, 2)}</pre></details></>}
    {error && <p className={styles.error} role="alert">{error}</p>}
  </section>
}
