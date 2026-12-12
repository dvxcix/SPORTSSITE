import assert from 'node:assert/strict'

export type InteractionState={
  dialogs?:{label:string|null;x?:number;y?:number;width?:number;height?:number;scrollWidth?:number}[]
  focus?:string|null;height?:number;overflow?:boolean;theme?:string;url?:string;width?:number
}
export type NormalizedInteractionReceipt={
  id:string;steps?:string[];screenshot?:string;capturedAt?:string;build?:string|number
  sourceSchema:'nested'|'flat';state:InteractionState
}
const object=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value)
const string=(value:unknown)=>typeof value==='string'?value:undefined
const number=(value:unknown)=>typeof value==='number'&&Number.isFinite(value)?value:undefined

/** Preserve observed values from both browser operators; never infer missing state. */
export function normalizeInteractionReceipt(value:unknown):NormalizedInteractionReceipt {
  assert.ok(object(value),'Each interaction receipt must be an object')
  assert.ok(typeof value.id==='string'&&value.id.length,'Each interaction receipt needs a stable state ID')
  if(value.steps!==undefined)assert.ok(Array.isArray(value.steps)&&value.steps.every(step=>typeof step==='string'),'Recorded steps must be strings')
  const nested=object(value.state),state=nested?value.state as Record<string,unknown>:value
  if(state.dialogs!==undefined)assert.ok(Array.isArray(state.dialogs),'Reported dialogs must be an array')
  const dialogs=Array.isArray(state.dialogs)?state.dialogs.map(dialog=>{
    assert.ok(object(dialog),'Each reported dialog must be an object')
    return{label:string(dialog.label)??string(dialog.name)??null,x:number(dialog.x),y:number(dialog.y),width:number(dialog.width),height:number(dialog.height),scrollWidth:number(dialog.scrollWidth)}
  }):undefined
  return{
    id:value.id,steps:value.steps as string[]|undefined,screenshot:string(value.screenshot),capturedAt:string(value.capturedAt)??string(value.at),
    build:typeof value.build==='string'||typeof value.build==='number'?value.build:undefined,sourceSchema:nested?'nested':'flat',
    state:{dialogs,focus:state.focus===null?null:string(state.focus),height:number(state.height),overflow:typeof state.overflow==='boolean'?state.overflow:undefined,theme:string(state.theme),url:string(state.url),width:number(state.width)},
  }
}

/** Latest capture per ID wins across schemas; later file entry breaks timestamp ties. */
export function latestInteractionReceipts(values:unknown[]):NormalizedInteractionReceipt[] {
  const latest=new Map<string,{receipt:NormalizedInteractionReceipt;time:number;index:number}>()
  values.forEach((value,index)=>{
    const receipt=normalizeInteractionReceipt(value),parsed=Date.parse(receipt.capturedAt??''),time=Number.isFinite(parsed)?parsed:-Infinity,previous=latest.get(receipt.id)
    if(!previous||time>previous.time||time===previous.time&&index>previous.index)latest.set(receipt.id,{receipt,time,index})
  })
  return[...latest.values()].map(item=>item.receipt)
}
