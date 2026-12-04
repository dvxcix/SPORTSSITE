import type { Worker } from 'tesseract.js'

export const PICK_IMAGE_MAX_BYTES=12*1024*1024
export function validatePickImage(file:Pick<File,'type'|'size'>) {
  if(!['image/png','image/jpeg','image/webp'].includes(file.type))throw new Error('Choose a PNG, JPEG or WebP screenshot.')
  if(file.size<=0||file.size>PICK_IMAGE_MAX_BYTES)throw new Error('Choose a screenshot smaller than 12 MB.')
}

/** Lazy local OCR. Pixels never enter an API request or a remote image URL. */
export async function readPickImage(file:File,signal:AbortSignal,onProgress:(message:string)=>void):Promise<string> {
  validatePickImage(file);signal.throwIfAborted()
  let bitmap:ImageBitmap|undefined,worker:Worker|undefined,canvas:HTMLCanvasElement|undefined
  let stopped=false
  let rejectInterrupted:(error:Error)=>void=()=>{}
  const interrupted=new Promise<never>((_,reject)=>{rejectInterrupted=reject});void interrupted.catch(()=>{})
  const stop=(error:Error)=>{if(stopped)return;stopped=true;if(worker)void worker.terminate();rejectInterrupted(error)}
  const abort=()=>stop(new DOMException('Reading cancelled','AbortError'))
  signal.addEventListener('abort',abort,{once:true})
  const deadline=setTimeout(()=>stop(new Error('Reading took too long. Try a smaller screenshot or paste its text.')),90_000)
  try {
    onProgress('Preparing screenshot reader…')
    if(typeof createImageBitmap!=='function')throw new Error('This browser cannot read screenshots. Paste the screenshot text instead.')
    bitmap=await Promise.race([createImageBitmap(file,{imageOrientation:'from-image'}).then(image=>{if(stopped)image.close();return image}),interrupted])
    if(bitmap.width*bitmap.height>24_000_000||bitmap.width<30||bitmap.height<30)throw new Error('Choose a clear screenshot up to 24 megapixels.')
    signal.throwIfAborted()
    const scale=Math.min(1,3600/Math.max(bitmap.width,bitmap.height))
    canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale)
    const context=canvas.getContext('2d');if(!context)throw new Error('The screenshot reader could not start. Paste its text instead.')
    context.drawImage(bitmap,0,0,canvas.width,canvas.height)
    const {createWorker}=await import('tesseract.js')
    signal.throwIfAborted()
    if(stopped)await interrupted
    const base=location.origin+'/ocr/pick-reader-v1'
    const pending=createWorker('eng',1,{workerPath:base+'/worker.min.js',corePath:base+'/core',langPath:base+'/lang',workerBlobURL:false,
      logger:event=>{if(!stopped&&!signal.aborted)onProgress(event.status==='recognizing text'?`Reading screenshot… ${Math.round(event.progress*100)}%`:'Preparing screenshot reader…')},errorHandler:()=>{}}).then(created=>{worker=created;if(stopped)void created.terminate();return created})
    worker=await Promise.race([pending,interrupted])
    if(stopped||signal.aborted)throw new DOMException('Reading cancelled','AbortError')
    const result=await Promise.race([worker.recognize(canvas),interrupted])
    signal.throwIfAborted()
    if(stopped)throw new Error('Reading took too long. Try a smaller screenshot or paste its text.')
    if(result.data.text.length>30_000)throw new Error('This screenshot contains too much text. Crop it and try again.')
    return result.data.text
  } finally {
    clearTimeout(deadline);signal.removeEventListener('abort',abort)
    if(worker&&!stopped)await worker.terminate()
    bitmap?.close();if(canvas){canvas.width=0;canvas.height=0}
  }
}
