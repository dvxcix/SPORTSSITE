import { MarketMovement } from './ResearchMetrics'
import { publicShareChange, type PublicShareSeries } from '@/lib/publicPickShares'
import styles from './PublicShareMovement.module.css'

const percent=(value:number|undefined)=>value==null?'—':`${(value*100).toFixed(1)}%`
const clock=new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/New_York'})
const full=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit',timeZone:'America/New_York'})

/** Same public category observation for every book/rung, not an estimate of
 * tickets on this exact contract. Prices keep their separate quote identity. */
export function PublicShareMovement({series,baseline='opening'}:{series?:PublicShareSeries|null;baseline?:'opening'|'previous'}) {
  if(!series)return <small className={styles.unavailable}>Public shares unavailable</small>
  const points=[series.current.team,series.current.category].filter(point=>point!=null)
  const at=points.map(point=>point.at).sort((a,b)=>Date.parse(b)-Date.parse(a))[0]
  return <div className={styles.root}>
    <div className={styles.caption}>
      <span><span className="sr-only">Public · </span>{baseline==='opening'?'Open':'Earlier'} → Latest</span>
      {at&&<time dateTime={at} title={`Public picks observed ${full.format(new Date(at))} ET`}>{clock.format(new Date(at))} ET</time>}
    </div>
    <dl>{(['team','category'] as const).map(kind=>{
      const current=series.current[kind],before=series[baseline]?.[kind],change=publicShareChange(series,kind,baseline)
      const coverageChanged=kind==='category'&&before&&current&&before.coverage!==current.coverage
      const label=kind==='team'?'Team share':'Category share'
      const details=current?`${label}: ${current.count.toLocaleString('en-US')} of ${current.total.toLocaleString('en-US')} recorded picks; ${current.pool} ${kind==='team'?'players':'categories'}. Public observed ${full.format(new Date(current.at))} ET. ${before?`${baseline==='opening'?'First public observation':'Earlier public observation'} ${full.format(new Date(before.at))} ET.`:'Comparison unavailable.'}${coverageChanged?' Category mix changed; percentages reflect the categories recorded at each observation.':''}`:`${label} unavailable`
      return <div className={styles.row} key={kind} title={details}>
        <dt>{label}</dt><dd><span aria-label={`${label}, ${baseline==='opening'?'first recorded':'earlier'} ${percent(before?.value)}, latest ${percent(current?.value)}`}>{percent(before?.value)} <span aria-hidden="true">→</span> <b>{percent(current?.value)}</b></span><MarketMovement value={change} metric="share" precision={2}/></dd>
        {coverageChanged&&<small className={styles.coverage}>Category mix changed</small>}
      </div>
    })}</dl>
  </div>
}
