import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import { nativeAppleConfig, nativeAppleTokenTable, revokeNativeAppleToken } from './nativeAppleCredentials'

export async function revokeNativeAppleCredentials(userId: string) {
  const config = nativeAppleConfig()
  if (!config) return
  try {
    const admin = createAdminClient()
    const { data, error } = await admin.from(nativeAppleTokenTable)
      .select('apple_subject,refresh_ciphertext').eq('user_id', userId).not('refresh_ciphertext', 'is', null)
    if (error) throw error
    for (const row of data ?? []) {
      await revokeNativeAppleToken(config, userId, row.refresh_ciphertext)
      const { error: removeError } = await admin.from(nativeAppleTokenTable).update({ refresh_ciphertext: null })
        .eq('user_id', userId).eq('apple_subject', row.apple_subject).eq('refresh_ciphertext', row.refresh_ciphertext)
      if (removeError) throw removeError
    }
  } catch {
    // Keep the encrypted credential for a retry and avoid logging Apple or
    // SlipSurge account identifiers. The deletion request remains valid.
    console.error('[native-apple] credential revocation pending')
  }
}
