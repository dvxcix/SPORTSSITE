import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { buildAuditItems } from '../src/app/design-review/full-audit/coverage'
import type { FrameHealth } from '../src/app/design-review/full-audit/frameHealth'
import { latestInteractionReceipts } from './beui-browser-receipts.mts'

type Receipt={id:string;label?:string;caption?:string;capturedAt?:string;build?:string|number;inspectionOnly?:boolean;screenshot?:string;health?:Record<string,FrameHealth>}
const hub=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
const args=process.argv.slice(2),index=args.indexOf('--receipts')
if(index<0||!args[index+1])throw Error('Provide --receipts <local final-browser-receipts.json>.')
const receiptPath=path.resolve(args[index+1]),receiptSource=await fs.readFile(receiptPath,'utf8')
const receipts=JSON.parse(receiptSource) as Receipt[]
assert.ok(Array.isArray(receipts),'Browser receipts must be an array')
const interactionIndex=args.indexOf('--interactions')
if(interactionIndex>=0&&!args[interactionIndex+1])throw Error('Provide --interactions <local interaction-receipts.json>.')
const interactionPath=interactionIndex>=0?path.resolve(args[interactionIndex+1]):null
const interactionSource=interactionPath?await fs.readFile(interactionPath,'utf8'):null
const interactions:unknown[]=interactionSource?JSON.parse(interactionSource):[]
assert.ok(Array.isArray(interactions),'Interaction receipts must be an array')
const interactionRecords=latestInteractionReceipts(interactions)
const read=async(file:string)=>JSON.parse(await fs.readFile(path.join(hub,file),'utf8'))
const [routes,catalog,inventory,source]=await Promise.all([read('review/beui-route-coverage-20261212.json'),read('review/catalog.json'),read('src/app/design-review/visual-audit/inventory.json'),read('docs/design/beui-source-inventory-20261212.json')])
const items=buildAuditItems(routes.routes,catalog,inventory),expected=new Map(items.map(item=>[item.id,item]))
const latest=new Map<string,{receipt:Receipt;time:number;index:number}>()
receipts.forEach((receipt,index)=>{
  assert.equal(typeof receipt.id,'string','Each receipt needs a stable surface ID')
  const parsed=Date.parse(receipt.capturedAt??''),time=Number.isFinite(parsed)?parsed:-Infinity,previous=latest.get(receipt.id)
  if(!previous||time>previous.time||time===previous.time&&index>previous.index)latest.set(receipt.id,{receipt,time,index})
})
const records=[...latest.values()].map(item=>item.receipt)
const frames=records.flatMap(receipt=>Object.entries(receipt.health??{}).map(([view,health])=>({id:receipt.id,view,health})))
const countBy=<T,>(values:T[],pick:(value:T)=>string)=>values.reduce<Record<string,number>>((counts,value)=>{const key=pick(value);counts[key]=(counts[key]??0)+1;return counts},{})
const observation=(predicate:(health:FrameHealth,view:string)=>boolean)=>{
  const matching=frames.filter(frame=>predicate(frame.health,frame.view))
  return{frames:matching.length,surfaces:new Set(matching.map(frame=>frame.id)).size}
}
const observations={
  documentOverflow:observation(health=>health.overflow),renderOrRecoveryState:observation(health=>health.error),loadingState:observation(health=>health.loading),
  notSettled:observation(health=>!health.settled),unnamedButtons:observation(health=>health.unnamed>0),unnamedFields:observation(health=>!!health.unnamedFields?.length),
  smallControlCandidates:observation(health=>!!health.smallControls?.length),pendingImages:observation(health=>health.pendingImages>0),failedImages:observation(health=>health.failedImages>0),
  themeMismatch:observation((health,view)=>health.theme!==(view.includes('dark')?'dark':'light')),
}
const missing=items.filter(item=>!latest.has(item.id)),dates=records.map(receipt=>receipt.capturedAt).filter((value):value is string=>!!value).sort()
const generatedAt=new Date().toISOString()
const interactionDates=interactionRecords.map(receipt=>receipt.capturedAt).filter((value):value is string=>!!value).sort()
const summary={
  generatedAt,receiptSource:{path:receiptPath,sha256:crypto.createHash('sha256').update(receiptSource).digest('hex'),rawRecords:receipts.length,selection:'Latest capturedAt per stable ID; later file entry breaks timestamp ties.'},
  limits:'Point-in-time saved observations. Route snapshots do not establish opened interaction coverage. Separate interaction receipts retain only explicitly recorded steps, resulting state and build when supplied; they do not establish unrecorded actions, all layouts or completed live tasks. No all-site visual pass is inferred. Build labels are retained only when recorded; receipts do not provide a source revision. Old flags stay recorded until newer measurements replace them.',
  sourceManifest:{generatedAt:source.generatedAt,sourceFiles:source.sourceFiles,routeEntries:source.routeEntries,componentFiles:source.componentFiles,controls:source.controls,nativePurposeCoverage:source.nativePurposeCoverage},
  canonicalRoutes:{pageTemplates:routes.routes.length,kinds:countBy(routes.routes,(route:{kind:string})=>route.kind),inspectionOnly:routes.routes.filter((route:{inspectionOnly:boolean})=>route.inspectionOnly).map((route:{template:string})=>route.template)},
  auditCoverage:{catalogSurfaces:items.length,latestReceiptIds:records.length,matchingCurrentIds:records.filter(receipt=>expected.has(receipt.id)).length,duplicateRecordsDiscarded:receipts.length-records.length,measuredSurfaces:records.filter(receipt=>Object.keys(receipt.health??{}).length).length,measuredFrames:frames.length,layouts:countBy(frames,frame=>frame.view),builds:countBy(records,receipt=>String(receipt.build??'not recorded')),firstCapture:dates[0]??null,lastCapture:dates.at(-1)??null,withoutSavedReceipt:missing.length,missingByArea:countBy(missing,item=>item.group),receiptIdsOutsideCurrentCatalog:records.filter(receipt=>!expected.has(receipt.id)).map(receipt=>receipt.id)},
  observations,
  routeSnapshotStates:{framesWithNoReportedDialog:frames.filter(frame=>frame.health.dialogs===0).length,framesWithReportedDialog:frames.filter(frame=>frame.health.dialogs>0).length,limits:'A zero-dialog route frame is a base/closed-dialog snapshot; it can still contain inline panels or disclosures. A dialog count alone is not proof of opening or testing that interaction.'},
  interactionEvidence:{source:interactionSource?{path:interactionPath,sha256:crypto.createHash('sha256').update(interactionSource).digest('hex')}:null,selection:'Normalize legacy at/state and flat capturedAt/name fields. Latest capture per stable ID wins; later file entry breaks timestamp ties.',rawRecords:interactions.length,latestStateIds:interactionRecords.length,duplicateRecordsDiscarded:interactions.length-interactionRecords.length,schemas:countBy(interactionRecords,receipt=>receipt.sourceSchema),builds:countBy(interactionRecords,receipt=>String(receipt.build??'not recorded')),statesWithRecordedSteps:interactionRecords.filter(receipt=>!!receipt.steps?.length).length,statesWithReportedOpenDialog:interactionRecords.filter(receipt=>!!receipt.state?.dialogs?.length).length,statesWithoutReportedOpenDialog:interactionRecords.filter(receipt=>receipt.state?.dialogs?.length===0).length,firstCapture:interactionDates[0]??null,lastCapture:interactionDates.at(-1)??null,viewports:countBy(interactionRecords,receipt=>`${receipt.state?.width??'unknown'}px ${receipt.state?.theme??'unknown'}`),limits:'These are browser-operator recorded actions and resulting state, separate from audit route frames. Recorded step prose is retained as evidence, not independently promoted to a full flow or visual pass. Missing dialogs, dimensions or build remain unknown.',latest:interactionRecords},
  latest:records.map(receipt=>({id:receipt.id,href:expected.get(receipt.id)?.href??null,capturedAt:receipt.capturedAt,build:receipt.build,inspectionOnly:receipt.inspectionOnly??false,currentInspectionOnly:expected.get(receipt.id)?.inspectionOnly??false,screenshot:receipt.screenshot,frames:Object.entries(receipt.health??{}).map(([view,health])=>({view,measuredAt:health.measuredAt,error:health.error,loading:health.loading,settled:health.settled,overflow:health.overflow,dialogs:health.dialogs,unnamedButtons:health.unnamed,unnamedFields:health.unnamedFields,smallControlCandidates:health.smallControls?.length??0,pendingImages:health.pendingImages,failedImages:health.failedImages,theme:health.theme}))})),
  missing:missing.map(item=>({id:item.id,href:item.href,group:item.group,inspectionOnly:item.inspectionOnly??false})),
}
const coverage=summary.auditCoverage,kinds=summary.canonicalRoutes.kinds
let md=`# Saved browser observations\n\nGenerated ${generatedAt} from the exact receipt-file SHA-256 recorded in the JSON companion. Latest capture per stable ID is retained; timestamp ties use the later file entry.\n\nThe current source manifest has **${routes.routes.length} canonical page templates**: ${kinds.page??0} pages, ${kinds['redirect only']??0} direct redirects, ${kinds['Legacy redirect only']??0} retired redirects and ${kinds['private harness']??0} private harnesses. The audit catalog contains **${items.length} surfaces** because tools and states are separate rows. Source coverage is ${source.sourceFiles} files, ${source.routeEntries} route entries and ${source.controls} control nodes; it is not rendered coverage.\n\nThe saved file has **${receipts.length} records**, reduced to **${records.length} latest surface IDs** (${receipts.length-records.length} older duplicates discarded). **${coverage.measuredSurfaces} surfaces supply ${frames.length} frame measurements** across ${Object.entries(coverage.layouts).map(([view,count])=>`${view}: ${count}`).join(', ')}. Capture interval: ${coverage.firstCapture} to ${coverage.lastCapture}. **${missing.length} current audit IDs have no saved receipt in this file.** The detailed missing list is in the JSON companion.\n\n| Saved observation | Frames | Distinct surfaces |\n| --- | ---: | ---: |\n`
for(const [key,value]of Object.entries(observations))md+=`| ${key.replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase()} | ${value.frames} | ${value.surfaces} |\n`
md+='\nCounts overlap. These are saved detector observations requiring the associated screenshot and source review. Captures may precede later detector, fixture or target fixes. Values are retained as observations, not reclassified as current defects or passes.\n\nBuild labels are retained only when recorded; neither file provides a source revision. The source manifest and saved measurements are distinct evidence. Fresh captures are required for changes made after a receipt. A surface ID, screenshot, active-control signature or dialog count does not prove a select/menu/drawer was opened, keyboard operation succeeded or a user task completed. **No all-site visual pass or full interaction certification is claimed.**\n'
md+=`\nThe route snapshots have **${summary.routeSnapshotStates.framesWithNoReportedDialog} frames with no reported dialog** and **${summary.routeSnapshotStates.framesWithReportedDialog} with a reported dialog**. The first count describes base/closed-dialog snapshots; inline panels may still be present. Neither count is treated as opened-interaction coverage.\n\nThe separate interaction file supplies **${interactions.length} records**, reduced to **${interactionRecords.length} latest explicit state IDs**. ${summary.interactionEvidence.statesWithReportedOpenDialog} resulting states report an open dialog; ${summary.interactionEvidence.statesWithoutReportedOpenDialog} report no open dialog. Capture interval: ${summary.interactionEvidence.firstCapture??'none'} to ${summary.interactionEvidence.lastCapture??'none'}. These records retain the browser operator's actual step descriptions and measured resulting state. They do not prove other states or layouts.\n\n| Explicit interaction state | Recorded steps | Resulting dialog | Viewport / theme | Captured |\n| --- | --- | --- | --- | --- |\n`
const cell=(value:unknown)=>String(value??'').replaceAll('|','\\|').replaceAll('\n',' ')
for(const receipt of interactionRecords)md+=`| ${cell(receipt.id)} | ${cell(receipt.steps?.join('; '))} | ${cell(receipt.state.dialogs===undefined?'Dialog state not recorded':receipt.state.dialogs.map(dialog=>dialog.label??'Unnamed dialog').join('; ')||'No open dialog reported')} | ${receipt.state?.width??'Unknown'}px / ${cell(receipt.state?.theme??'unknown')} | ${cell(receipt.capturedAt)}${receipt.build!==undefined?' (build '+cell(receipt.build)+')':''} |\n`
md+='\nThis is a point-in-time summary of the saved private captures. Route and interaction counts remain separate; no complete live-task or all-site visual certification is inferred.\n'
const out=path.join(hub,'docs/design')
await Promise.all([fs.writeFile(path.join(out,'beui-rendered-observations-20261212.json'),JSON.stringify(summary,null,2)+'\n'),fs.writeFile(path.join(out,'beui-rendered-observations-20261212.md'),md)])
process.stdout.write(JSON.stringify({canonicalPageTemplates:routes.routes.length,auditSurfaces:items.length,...coverage,observations,routeSnapshotStates:summary.routeSnapshotStates,interactionEvidence:{rawRecords:interactions.length,latestStateIds:interactionRecords.length,statesWithReportedOpenDialog:summary.interactionEvidence.statesWithReportedOpenDialog,statesWithoutReportedOpenDialog:summary.interactionEvidence.statesWithoutReportedOpenDialog,viewports:summary.interactionEvidence.viewports,lastCapture:summary.interactionEvidence.lastCapture}},null,2)+'\n')
