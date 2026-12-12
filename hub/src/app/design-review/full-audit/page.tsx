import { notFound } from 'next/navigation'
import { FullAudit } from './FullAudit'
import catalog from '../../../../review/catalog.json'
import inventory from '../visual-audit/inventory.json'
import memberSurfaces from '../../../../review/member-surfaces.json'
import routeCoverage from '../../../../review/beui-route-coverage-20261212.json'
import { buildAuditItems } from './coverage'

export default async function FullAuditPage({searchParams}:{searchParams:Promise<{surface?:string;scope?:string;range?:string}>}) {
  if (process.env.NEXT_PUBLIC_DESIGN_REVIEW !== '1') notFound()
  const query=await searchParams
  if(query.scope==='members')return <FullAudit items={memberSurfaces} initialId={query.surface} narrow={query.range==='narrow'}/>
  const all=buildAuditItems(routeCoverage.routes,catalog,inventory)
  const items=query.scope==='research'?all.filter(row=>/NBA|NFL|MLB|Seasonal tools/.test(row.group)||/^\/(research|workspace|the-paint|the-sideline|dugout|odds-terminal|sports)/.test(row.href)):all
  return <FullAudit items={items} initialId={query.surface} narrow={query.range==='narrow'}/>
}
