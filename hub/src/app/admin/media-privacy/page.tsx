import { creatorAdminAuth } from '@/lib/creatorAdminAuth'
import { MediaPrivacyRepair } from './repair'
export default async function MediaPrivacyPage() {
 const actor = await creatorAdminAuth()
 if (!actor.user) return <p role="alert">{actor.error}</p>
 return <MediaPrivacyRepair/>
}
