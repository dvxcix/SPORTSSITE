export type AuditItem = {
  id:string; label:string; group:string; href:string; role:string; source?:string
  kind?:string; status?:string; instructions?:string; expectedDialog?:boolean; inspectionOnly?:boolean
  redirect?:{destination:string;source:string;sourceSha256:string}
}
type RouteRow={source:string;template:string;href:string;role:string;kind:string;label:string;group:string;inspectionOnly?:boolean;redirect?:AuditItem['redirect']}
type CatalogRow={name:string;href:string;group:string;source:string}
type InventoryRow={id:string;label:string;group:string;source?:string|null;route?:string|null}

export function auditHref(href:string) {
  const url=new URL(href,'http://127.0.0.1')
  if(url.pathname==='/research'&&!url.searchParams.has('date'))url.searchParams.set('date','2030-11-20')
  if(['/sports','/scores'].includes(url.pathname)&&!url.searchParams.has('date'))url.searchParams.set('date','2030-11-20')
  if(url.pathname==='/the-paint') {
    if(!url.searchParams.has('date'))url.searchParams.set('date','2030-11-20')
    if(!url.searchParams.has('game'))url.searchParams.set('game','900001')
  }
  return url.pathname+url.search
}
function role(href:string,group:string,preferred?:string) {
  const pathname=new URL(href,'http://127.0.0.1').pathname
  if(pathname==='/onboarding')return'onboarding'
  if(pathname.startsWith('/admin')||pathname==='/settings/volt'||/MLB|Seasonal tools/.test(group))return'admin'
  if(['/creators/studio','/creators/payouts'].includes(pathname))return'creator'
  if(pathname==='/'||pathname.startsWith('/auth/')||pathname.startsWith('/preview/')||['/about','/faq','/support','/terms','/privacy','/responsible-gambling','/pricing','/creators/apply'].includes(pathname))return'guest'
  return preferred??'member'
}
function interaction(row:InventoryRow):Pick<AuditItem,'instructions'|'expectedDialog'> {
  const label=row.label.replace(/^.*?·\s*/,'')
  if(row.id.startsWith('nfl-drawer:'))return{instructions:`Open a player breakdown, then select ${row.id.slice(11)}. Verify the selected drawer section.`,expectedDialog:true}
  if(row.id.startsWith('nfl-cheatsheet:'))return{instructions:`In Cheatsheets select ${row.id.slice(15)}. Verify its actual data/empty state.`}
  if(row.id.startsWith('nfl-matchup:'))return{instructions:`In Matchup Lab select ${row.id.slice(12)}. Verify the active lane and its actual state.`}
  if(row.id.startsWith('nfl-edge:'))return{instructions:`Open Slate Edge, then select ${row.id.slice(9)}.`,expectedDialog:true}
  if(row.id.startsWith('nfl-tool:'))return{instructions:`Open ${row.id.slice(9)} using the existing board controls. Do not save, publish, replay a job or change access.`,expectedDialog:!/Game lines/.test(row.id)}
  if(!row.id.startsWith('route:')&&!row.route?.includes('?')&&!row.id.startsWith('nfl:research'))return{instructions:`Open the existing ${label} state. A route overview does not certify this interaction.`}
  return{}
}

/** Coverage is current-source metadata. Historical release checks stay in their dated ledger. */
export function buildAuditItems(routes:readonly RouteRow[],catalog:readonly CatalogRow[],inventory:readonly InventoryRow[]):AuditItem[] {
  const result:AuditItem[]=[]
  const ids=new Set<string>()
  const destinations=new Set<string>()
  const add=(item:AuditItem)=>{
    if(ids.has(item.id))return
    const href=auditHref(item.href)
    const legacy=/^\/(blog|forum|pages|events)(\/|$)/.test(href)
    const inspectionOnly=item.inspectionOnly||['/design-review','/design-review/visual-audit','/design-review/full-audit'].includes(new URL(href,'http://127.0.0.1').pathname)
    result.push({...item,href,inspectionOnly,kind:legacy?(item.redirect||item.kind?.toLowerCase().includes('redirect only')?'Legacy redirect only':'Legacy direct route'):item.kind,status:'Pending current BEUI browser review'})
    ids.add(item.id);destinations.add(href+'|'+item.role)
  }
  for(const row of routes)add({id:'route:'+row.template,label:row.label,group:row.group,href:row.href,role:role(row.href,row.group,row.role),source:row.source,kind:row.kind,inspectionOnly:row.inspectionOnly,redirect:row.redirect})
  catalog.forEach((row,index)=>{
    const href=auditHref(row.href),itemRole=role(href,row.group)
    if(destinations.has(href+'|'+itemRole))return
    add({id:`catalog:${index}:${row.href}`,label:row.name,group:row.group,href,role:itemRole,source:row.source,kind:'Catalog tool/view'})
  })
  for(const row of inventory) {
    if(ids.has(row.id))continue
    const previous=row.source?catalog.find(item=>item.source===row.source):undefined
    let href=row.route&&!row.route.includes('[')?row.route:previous?.href
    if(!href)href=row.group.startsWith('NFL')?'/the-sideline':row.group.startsWith('NBA')?'/the-paint':'/feed'
    if(row.id==='shared:Player comparison')href='/the-paint'
    if(row.id==='shared:Confirmation dialogs')href='/workspace'
    add({id:row.id,label:row.label,group:row.group,href,role:role(href,row.group),source:row.source??undefined,kind:'Inventory interaction',...interaction(row)})
  }
  return result
}
