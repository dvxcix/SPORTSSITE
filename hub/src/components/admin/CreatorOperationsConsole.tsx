'use client'

import { SiteInput } from '@/components/ui/SiteInput'

import { Button as WorkspaceButton } from '@/components/motion/button'

import { SiteSelect } from '@/components/ui/SiteSelect'
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Search, Users, Layers3, WalletCards } from 'lucide-react'
import { MemberAvatar } from '@/components/social/MemberAvatar'
import { hasCurrentCreatorAccess } from '@/lib/creatorCommerce'
import { recentCreatorReceipts } from '@/lib/creatorBusiness'
import type { CreatorOperationsData } from '@/lib/creatorOperations'
import { CreatorManagementActions } from './CreatorManagementActions'
import styles from '@/app/admin/creators/AdminCreators.module.css'

export function CreatorOperationsConsole({data}:{data:CreatorOperationsData}) {
  const [search,setSearch]=useState(''),[filter,setFilter]=useState('all'),[selected,setSelected]=useState('all')
  const query=search.trim().toLowerCase()
  const active=data.members.filter(member=>hasCurrentCreatorAccess(member))
  const creators=useMemo(()=>data.creators.filter(creator=>{
    const ownerGroups=data.groups.filter(group=>group.owner_id===creator.id)
    const ownerOffers=data.offers.filter(offer=>offer.creator_id===creator.id)
    return `${creator.username} ${creator.display_name} ${creator.email} ${ownerGroups.map(group=>group.name).join(' ')} ${ownerOffers.map(offer=>offer.title).join(' ')}`.toLowerCase().includes(query)
      && (filter==='all'||filter==='free'&&ownerGroups.some(group=>group.access_type==='free')||filter==='paid'&&ownerOffers.length>0||filter==='attention'&&ownerOffers.length>0&&creator.creator_commerce_status!=='ready')
  }),[data,query,filter])
  const selectedCreator=data.creators.find(creator=>creator.id===selected)
  const inScope=(id:string)=>selected==='all'?creators.some(creator=>creator.id===id):id===selected
  const owner=(id:string)=>data.creators.find(creator=>creator.id===id)
  const groups=data.groups.filter(group=>inScope(group.owner_id)),offers=data.offers.filter(offer=>inScope(offer.creator_id)),members=data.members.filter(member=>inScope(member.creator_id)),events=data.events.filter(event=>inScope(event.creator_id))
  return <>
    <div className={styles.stats}>{[{label:'Community owners & creators',value:data.creators.length,Icon:Users},{label:'Communities',value:data.groups.length,Icon:Users},{label:'Live offers',value:data.offers.filter(offer=>offer.status==='active').length,Icon:Layers3},{label:'Current paid members',value:active.length,Icon:WalletCards}].map(({label,value,Icon})=><div className={styles.stat} key={label}><Icon size={18}/><div><strong>{value}</strong><span>{label}</span></div></div>)}</div>
    <section className={styles.section} aria-labelledby="creator-roster-title">
      <header><div><h2 id="creator-roster-title">People & communities</h2><p className={styles.help}>Free community owners, paid creators and platform admins.</p></div></header>
      <div className={styles.filters}><label className={styles.search}><Search size={17}/><SiteInput aria-label="Find creator or community" placeholder="Find a creator, community or email" value={search} onChange={event=>{setSearch(event.target.value);setSelected('all')}}/></label><SiteSelect aria-label="Creator type" value={String(filter)} onValueChange={nextValue => {setFilter(nextValue);setSelected('all')}} options={[{ value: String("all"), label: ("All creators").trim() }, { value: String("free"), label: ("Free communities").trim() }, { value: String("paid"), label: ("Paid offers").trim() }, { value: String("attention"), label: ("Payment setup needs attention").trim() }]}/></div>
      <div className={styles.roster} role="region" aria-label="Creator roster" tabIndex={0}><table><thead><tr><th>Creator</th><th>Whop status</th><th>Communities</th><th>Offers</th><th>Current members</th><th>Manage</th></tr></thead><tbody>{creators.map(creator=><tr key={creator.id} data-selected={selected===creator.id}><td><div className={styles.memberIdentity}><MemberAvatar src={creator.avatar_url} name={creator.display_name||creator.username} size={36} ringStyle={creator.avatar_ring_style} ringColor={creator.avatar_ring_color}/><div><Link href={`/profile/${creator.username}`}>{creator.display_name||creator.username}</Link><small>@{creator.username} · {creator.email||creator.account_type}</small></div></div></td><td><span className={creator.creator_commerce_status==='ready'?styles.ready:styles.attention}>{creator.linked?(creator.creator_commerce_status||'Needs check'):'Not connected'}</span><small>{creator.creator_commerce_updated_at?`Checked ${new Date(creator.creator_commerce_updated_at).toLocaleDateString()}`:'Paid setup optional'}</small></td><td data-label="Communities">{data.groups.filter(group=>group.owner_id===creator.id).length}</td><td data-label="Offers">{data.offers.filter(offer=>offer.creator_id===creator.id).length}</td><td data-label="Current members">{active.filter(member=>member.creator_id===creator.id).length}</td><td><WorkspaceButton variant="plain" type="button" aria-pressed={selected===creator.id} onClick={()=>setSelected(selected===creator.id?'all':creator.id)}>{selected===creator.id?'Show everyone':'View details'}</WorkspaceButton></td></tr>)}</tbody></table>{!creators.length&&<p className={styles.empty}>No creators match these filters.</p>}</div>
      <p className={styles.help}>Up to 500 recent records per section; payment activity shows the latest 100 events. Whop readiness is last reported; publication always checks it again.</p>
    </section>
    <section className={styles.section} aria-label="Selected creator details">
      <header><div><h2>{selectedCreator?selectedCreator.display_name||selectedCreator.username:'Creator details'}</h2><p className={styles.help}>{selectedCreator?`@${selectedCreator.username}`:'Showing people who match your filters.'}</p></div>{selectedCreator?.linked&&<CreatorManagementActions kind="creator" id={selectedCreator.id} status={selectedCreator.creator_commerce_status||'unknown'}/>}</header>
      <h3>Communities</h3><div className={styles.rows}>{groups.map(group=><div className={styles.row} key={group.id}><div><Link href={`/groups/${group.slug}`}>{group.name}</Link><span>@{owner(group.owner_id)?.username} · {group.access_type==='paid'?'Paid':group.is_public?'Free · public':'Free · invite only'} · {group.member_count} members</span></div><Link href={`/admin/groups?owner=${group.owner_id}`}>Manage community</Link></div>)}{!groups.length&&<p className={styles.empty}>No communities in this view.</p>}</div>
      <h3>Offers</h3><div className={styles.rows}>{offers.map(offer=><div className={styles.row} key={offer.id}><div><Link href={`/creators/offers/${offer.id}`}>{offer.title}</Link><span>@{owner(offer.creator_id)?.username} · {offer.currency.toUpperCase()} {Number(offer.price).toFixed(2)} {offer.product_type==='membership'?`every ${offer.billing_period_days||30} days`:`${offer.billing_period_days||30} days access`} · Fees managed in Whop</span></div><b data-status={offer.status}>{offer.status}</b><CreatorManagementActions kind="product" id={offer.id} status={offer.status}/></div>)}{!offers.length&&<p className={styles.empty}>No paid offers in this view.</p>}</div>
      <h3>Paid membership access</h3><p className={styles.help}>Access holds are reversible and survive provider updates. They do not cancel billing or issue refunds.</p><div className={styles.rows}>{members.map(member=><div className={styles.row} key={member.id}><div><Link href={member.member?.username?`/profile/${member.member.username}`:`/admin/users?search=${member.user_id}`}>{member.member?.display_name||member.member?.username||'Member'}</Link><span>{data.offers.find(offer=>offer.id===member.product_id)?.title||'Creator offer'} · @{owner(member.creator_id)?.username}{member.current_period_end?` · Paid through ${new Date(member.current_period_end).toLocaleString()}`:''}</span>{member.admin_revoked_reason&&<span>Hold: {member.admin_revoked_reason}</span>}</div><b data-status={member.admin_revoked_at?'revoked':hasCurrentCreatorAccess(member)?member.status:'expired'}>{member.admin_revoked_at?'Access held':hasCurrentCreatorAccess(member)?member.status:member.status==='active'||member.status==='trialing'?'Expired':member.status}</b><CreatorManagementActions kind="entitlement" id={member.id} status={member.status} held={Boolean(member.admin_revoked_at)}/></div>)}{!members.length&&<p className={styles.empty}>No paid memberships in this view.</p>}</div>
      <h3>Recent payment activity</h3><p className={styles.help}>Successful receipts in these events: {recentCreatorReceipts(events)}. This is a recent activity window, before refunds, platform and processing fees.</p><div className={styles.rows}>{events.map(event=><div className={styles.row} key={event.id}><div><strong>{event.event_type}</strong><span>@{owner(event.creator_id)?.username||'creator'} · {new Date(event.created_at).toLocaleString()}</span></div><b data-status={event.status||'recorded'}>{event.status||'recorded'}</b><span>{event.amount==null?'Recorded':`${(event.currency||'usd').toUpperCase()} ${Number(event.amount).toFixed(2)}`}</span></div>)}{!events.length&&<p className={styles.empty}>No payment activity yet.</p>}</div>
    </section>
  </>
}
