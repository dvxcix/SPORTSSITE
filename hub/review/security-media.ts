import { NextRequest, NextResponse } from 'next/server'
import { validateUploadImage } from '../src/lib/uploadImage'
import { REVIEW_USER_ID } from './database'
const images = new Map<string, { bytes: Buffer; type: string }>()
export async function securityMediaReview(request: NextRequest) {
 const path=request.nextUrl.pathname
 if(path==='/api/upload' && request.method==='POST'){
  const form=await request.formData(),file=form.get('file')
  if(!(file instanceof File))return NextResponse.json({error:'Choose an image.'},{status:400})
  try {const image=await validateUploadImage(Buffer.from(await file.arrayBuffer()),file.type,8*1024*1024)
   const url='/api/attachments/'+REVIEW_USER_ID+'/'+crypto.randomUUID()+'.'+image.ext
   images.set(url,{bytes:image.buffer,type:image.contentType})
   return NextResponse.json({publicUrl:url})
  }catch{return NextResponse.json({error:'Choose a valid JPG, PNG, GIF, WebP or AVIF image under 8 MB.'},{status:400})}
 }
 if(path.startsWith('/api/attachments/')){
  const image=images.get(path)
  return image?new NextResponse(new Uint8Array(image.bytes),{headers:{'Content-Type':image.type,'Cache-Control':'private, no-store'}}):new NextResponse(null,{status:404})
 }
 if(path==='/api/admin/media-privacy')return NextResponse.json({remaining:request.method==='POST'?0:5,protected:95})
 return null
}
