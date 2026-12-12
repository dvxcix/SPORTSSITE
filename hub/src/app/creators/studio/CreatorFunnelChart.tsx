'use client'

import { StackedBarChart, StackedBarChartPlot, StackedBarChartTooltip } from '@/components/charts/stacked-bar-chart'
import { DigitSwap } from '@/components/motion/digit-swap'
import styles from './CreatorAnalyticsDashboard.module.css'

const series = [{ id: 'events', label: 'Recorded events', color: 'bg-[var(--accent-fill)]' }]

/** The four existing funnel counts, without invented conversion or time-series data. */
export function CreatorFunnelChart({ steps }: { steps: readonly { label: string; value: number }[] }) {
  return <div className={styles.funnelChart}>
    <StackedBarChart data={steps.map(step => ({ id: step.label, label: step.label, values: { events: step.value } }))} series={series} label="From discovery to access, recorded events">
      <StackedBarChartPlot className="h-36" gapClassName="gap-4"><StackedBarChartTooltip className="w-36"/></StackedBarChartPlot>
      <dl className={styles.funnelLabels}>{steps.map(step => <div key={step.label}><dt>{step.label}</dt><dd><DigitSwap value={step.value}/></dd></div>)}</dl>
    </StackedBarChart>
  </div>
}
