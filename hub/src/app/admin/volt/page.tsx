import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import { VoltAdminConsole } from '@/components/volt/VoltAdminConsole'
import styles from '@/components/volt/admin.module.css'
export const dynamic='force-dynamic'
export default function VoltAdministration(){return <div className={styles.page}><AdminPageHeader title="VOLT" description="Member usage, balances and billing."/><VoltAdminConsole/></div>}
