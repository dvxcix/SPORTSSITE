import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import { VoltAdminConsole } from '@/components/volt/VoltAdminConsole'
export const dynamic='force-dynamic'
export default function VoltAdministration(){return <><AdminPageHeader title="VOLT" description="Member usage, balances and billing."/><VoltAdminConsole/></>}
