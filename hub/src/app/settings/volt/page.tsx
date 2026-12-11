import {redirect} from 'next/navigation'
import {createClient} from '@/lib/supabase/server'
import {SettingsShell} from '@/components/settings/SettingsShell'
import {VoltAccountSettings} from '@/components/volt/VoltAccountSettings'
export const dynamic='force-dynamic'
export default async function VoltSettings() {
 const db=await createClient(),{data:{user}}=await db.auth.getUser()
 if(!user)redirect('/auth/login?next=/settings/volt')
 const [profile, assurance]=await Promise.all([
  db.from('users').select('account_type').eq('id',user.id).maybeSingle(),
  db.auth.mfa.getAuthenticatorAssuranceLevel(),
 ])
 if(profile.error||profile.data?.account_type!=='admin')redirect('/settings')
 if(assurance.error||!assurance.data||assurance.data.nextLevel==='aal2'&&assurance.data.currentLevel!=='aal2')redirect('/settings/security?next=/settings/volt')
 return <SettingsShell active="/settings/volt" title="VOLT & Sparks" description="Your Sparks, preferences and usage."><VoltAccountSettings/></SettingsShell>
}
