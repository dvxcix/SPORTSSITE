import { createHash } from 'node:crypto'
export const voltCustomerId = (userId: string) => createHash('sha256').update('slipsurge:volt:' + userId).digest('hex')
export type VoltCustomer = { userId: string; profileId?: string }
export function voltCustomerHeaders(customer?: VoltCustomer): Record<string, string> {
  if (!customer?.profileId) return {}
  if (!/^uprof_[A-Za-z0-9]+$/.test(customer.profileId)) throw new Error('Invalid provider account')
  return { 'anthropic-user-profile-id': customer.profileId }
}
