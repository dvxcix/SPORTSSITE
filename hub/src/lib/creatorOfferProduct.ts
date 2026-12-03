import 'server-only'
import { creatorWhop } from './creatorWhop'

type Product = { id:string; account?:{id:string}|null; account_id?:string; metadata?:Record<string,unknown>|null }
type Input = { id:string; creator_id:string; title:string; description:string|null; whop_product_id?:string|null }

/** A renewal variant must belong to a real product. Find the original resource
 * after an uncertain save, including after Whop's 24-hour idempotency window.
 * Never match a different creator's product by title or infer it from a price. */
export async function creatorOfferProduct(product:Input,accountId:string):Promise<string> {
  const owns=(value:Product)=>/^prod_[A-Za-z0-9]+$/.test(value.id)
    && (value.account?.id??value.account_id)===accountId
    && value.metadata?.slipsurge_product_id===product.id
    && value.metadata?.slipsurge_creator_id===product.creator_id
  if(product.whop_product_id){
    const saved=await creatorWhop<Product>(`/products/${encodeURIComponent(product.whop_product_id)}`)
    if(!owns(saved))throw new Error('Saved creator product could not be verified')
    return saved.id
  }
  const matches:Product[]=[]
  let cursor:string|undefined
  for(let page=0;page<3;page++){
    const query=new URLSearchParams({account_id:accountId,first:'100',query:product.title})
    if(cursor)query.set('after',cursor)
    const list=await creatorWhop<{data:Product[];page_info:{has_next_page:boolean;end_cursor:string|null}}>(`/products?${query}`)
    if(!Array.isArray(list.data)||!list.page_info)throw new Error('Creator product lookup unavailable')
    matches.push(...list.data.filter(owns))
    if(!list.page_info.has_next_page){
      if(matches.length>1)throw new Error('Creator product identity is ambiguous')
      if(matches.length===1)return matches[0].id
      const created=await creatorWhop<Product>('/products',{
        account_id:accountId,title:product.title,description:product.description,
        visibility:'hidden',send_welcome_message:false,
        metadata:{slipsurge_product_id:product.id,slipsurge_creator_id:product.creator_id},
      },`slipsurge-product-${product.id}`)
      if(!owns(created))throw new Error('Creator product identity unavailable')
      return created.id
    }
    if(!list.page_info.end_cursor||list.page_info.end_cursor===cursor)throw new Error('Creator product lookup incomplete')
    cursor=list.page_info.end_cursor
  }
  throw new Error('Creator product lookup incomplete')
}
