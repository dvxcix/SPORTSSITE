export type ControlIssue={tag:string;label:string;width:number;height:number}
export type FrameHealth={
  url:string;width:number;overflow:boolean;headings:string[];text:number;error:boolean;theme:string;loading:boolean;settled:boolean
  tables:number;dialogs:number;unnamed:number;unnamedFields:string[];smallButtons:ControlIssue[];smallControls:ControlIssue[]
  scrollTables:{wide:boolean;label:string|null;keyboard:boolean;firstHeader:string|null|undefined}[]
  pendingImages:number;failedImages:number;fontsReady:boolean;signature:string;measuredAt:string
}
const clean=(value:string|null|undefined)=>(value??'').replace(/\s+/g,' ').trim()
export function accessibleControlName(el:Element,doc:Document) {
  const labelled=el.getAttribute('aria-labelledby')?.split(/\s+/).map(id=>clean(doc.getElementById(id)?.textContent)).filter(Boolean).join(' ')
  if(labelled)return labelled
  const direct=clean(el.getAttribute('aria-label'))||clean(el.getAttribute('title'))
  if(direct)return direct
  const labels='labels'in el?Array.from((el as HTMLInputElement).labels??[]).map(label=>clean(label.textContent)).join(' '):''
  if(labels)return labels
  if(el.tagName==='INPUT'&&['button','submit','reset'].includes((el as HTMLInputElement).type))return clean((el as HTMLInputElement).value)
  return /^(BUTTON|A)$/.test(el.tagName)?clean(el.textContent):''
}
/** Mechanical observation only. This never labels a view visually approved. */
export function measureFrame(win:Window,quiet:boolean):FrameHealth {
  const doc=win.document,root=doc.documentElement
  const visible=(el:Element)=>el.getClientRects().length>0&&!el.closest('[hidden],[inert],[aria-hidden="true"]')&&win.getComputedStyle(el).visibility!=='hidden'&&win.getComputedStyle(el).display!=='none'
  const dialogs=Array.from(doc.querySelectorAll<HTMLElement>('[role="dialog"],dialog[open]')).filter(visible)
  const scope=dialogs.at(-1)??doc.querySelector<HTMLElement>('main')??doc.body
  const textNodes:string[]=[]
  const walker=doc.createTreeWalker(scope,4)
  while(walker.nextNode()){const parent=walker.currentNode.parentElement;if(parent&&visible(parent))textNodes.push(walker.currentNode.textContent??'')}
  const text=clean(textNodes.join(' '))
  const buttons=Array.from(scope.querySelectorAll<HTMLButtonElement>('button')).filter(visible)
  const fields=Array.from(scope.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement>('input:not([type="hidden"]),select,textarea')).filter(visible)
  const actionableLinks=Array.from(scope.querySelectorAll<HTMLAnchorElement>('a')).filter(el=>visible(el)&&!!el.closest('nav,[role="navigation"],footer')||visible(el)&&(/button|action|submit|primary|secondary/i.test(el.className)||el.getAttribute('role')==='button'))
  const controlIssue=(el:HTMLElement):ControlIssue|null=>{
    let target:HTMLElement=el
    if(el.tagName==='INPUT') {
      const input=el as HTMLInputElement
      const labels=Array.from(input.labels??[]).filter(visible)
      // A label owning a nested input is itself an activation/focus target.
      // External file/choice labels also supply the platform control's hit area.
      const enclosing=input.closest('label')
      const label=labels.find(label=>label===enclosing)??(['checkbox','radio','file'].includes(input.type)?labels[0]:undefined)
      if(label)target=label
    }
    const rect=target.getBoundingClientRect(),minimum=win.innerWidth<900?44:28
    return rect.width>0&&rect.height>0&&(rect.width<minimum-.1||rect.height<minimum-.1)?{tag:el.tagName.toLowerCase(),label:accessibleControlName(el,doc),width:Math.round(rect.width),height:Math.round(rect.height)}:null
  }
  const smallButtons=buttons.map(controlIssue).filter((value):value is ControlIssue=>!!value)
  const smallControls=[...buttons,...fields,...actionableLinks].map(controlIssue).filter((value):value is ControlIssue=>!!value)
  const tables=Array.from(scope.querySelectorAll<HTMLTableElement>('table')).filter(visible)
  // Component examples, buttons and table refreshes can be busy while the page
  // remains usable. Only the active scope or an explicit route fallback blocks it.
  const routeLoading='.ss-route-loading,[data-kind="loading"]:not([data-compact="true"])'
  const busy=scope.matches('[aria-busy="true"],'+routeLoading)||Array.from(scope.querySelectorAll<HTMLElement>(routeLoading)).some(visible)
  const error=Array.from(scope.querySelectorAll('[data-kind="error"]')).some(visible)||scope.matches('[data-kind="error"]')||/Application error|Internal Server Error|This page could not be found|That page is not here|We could not load (?:this view|the app)|This page hit a snag/.test(text)
  const images=Array.from(scope.querySelectorAll<HTMLImageElement>('img')).filter(visible)
  const pendingImages=images.filter(image=>!image.complete).length,failedImages=images.filter(image=>image.complete&&image.currentSrc&&image.naturalWidth===0).length
  const fontsReady=!doc.fonts||doc.fonts.status==='loaded'
  const headings=Array.from(scope.querySelectorAll('h1,h2,h3')).filter(visible).map(el=>clean(el.textContent))
  const active=Array.from(scope.querySelectorAll('[aria-selected="true"],[aria-pressed="true"],[aria-expanded="true"]')).filter(visible).map(el=>accessibleControlName(el,doc))
  const url=new URL(win.location.href)
  for(const key of [...url.searchParams.keys()])if(/token|secret|code|proof|state|key/i.test(key)&&!key.startsWith('review'))url.searchParams.set(key,'[redacted]')
  return{
    url:url.pathname+url.search,width:win.innerWidth,overflow:root.scrollWidth>win.innerWidth+1,headings,text:text.length,error,theme:root.dataset.theme??'',loading:busy||text.length<20,
    settled:quiet&&fontsReady&&pendingImages===0&&!busy&&text.length>=20&&root.dataset.appearanceReady==='true',tables:tables.length,dialogs:dialogs.length,
    unnamed:buttons.filter(el=>!accessibleControlName(el,doc)).length,unnamedFields:fields.filter(el=>!accessibleControlName(el,doc)).map(el=>el.tagName.toLowerCase()+(el.getAttribute('type')?':'+el.getAttribute('type'):'')),smallButtons,smallControls,
    scrollTables:tables.map(table=>{let parent=table.parentElement;while(parent&&parent!==doc.body&&!/auto|scroll/.test(win.getComputedStyle(parent).overflowX))parent=parent.parentElement;return{wide:!!parent&&table.getBoundingClientRect().width>parent.clientWidth+2,label:parent?.getAttribute('aria-label')??null,keyboard:(parent?.tabIndex??-1)>=0,firstHeader:table.querySelector('th')?.textContent}}),
    pendingImages,failedImages,fontsReady,signature:JSON.stringify({url:url.pathname+url.search,headings,dialogs:dialogs.length,active}),measuredAt:new Date().toISOString(),
  }
}
