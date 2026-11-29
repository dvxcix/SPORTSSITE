import 'server-only'
import { createCipheriv, createDecipheriv, createHash, createPrivateKey, randomBytes, sign } from 'node:crypto'

export const nativeAppleTokenTable = 'native_apple_sign_in_tokens'
const issuer = 'https://appleid.apple.com'

export function nativeAppleConfig() {
  const keyId = process.env.SLIPSURGE_APPLE_SIGN_IN_KEY_ID
  const teamId = process.env.SLIPSURGE_APPLE_SIGN_IN_TEAM_ID
  const privateKey = process.env.SLIPSURGE_APPLE_SIGN_IN_PRIVATE_KEY
  const encodedKey = process.env.SLIPSURGE_APPLE_SIGN_IN_TOKEN_KEY
  const clientId = 'com.slipsurge.ios'
  if (!keyId || !teamId || !privateKey || !encodedKey || !/^[A-Za-z0-9_-]{43}$/.test(encodedKey)) return null
  try {
    const signingKey = createPrivateKey(privateKey.replace(/\\n/g, '\n'))
    const encryptionKey = Buffer.from(encodedKey, 'base64url')
    if (signingKey.asymmetricKeyDetails?.namedCurve !== 'prime256v1' || encryptionKey.length !== 32) return null
    return { keyId, teamId, clientId, signingKey, encryptionKey }
  } catch {
    return null
  }
}

type AppleConfig = NonNullable<ReturnType<typeof nativeAppleConfig>>

function clientSecret(config: Omit<AppleConfig, 'encryptionKey'>, now = Math.floor(Date.now() / 1000)) {
  const claims = { iss: config.teamId, sub: config.clientId, aud: issuer, iat: now, exp: now + 300 }
  const header = { alg: 'ES256', kid: config.keyId }
  const encoded = [header, claims].map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.')
  const signature = sign('sha256', Buffer.from(encoded), { key: config.signingKey, dsaEncoding: 'ieee-p1363' })
  return `${encoded}.${signature.toString('base64url')}`
}

export function parseNativeAppleCredential(value: unknown) {
  if (!value || typeof value !== 'object') return null
  const { identityToken, authorizationCode, nonce } = value as Record<string, unknown>
  if (typeof identityToken !== 'string' || identityToken.length > 4096 ||
      !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(identityToken)) return null
  if (typeof authorizationCode !== 'string' || !/^[A-Za-z0-9._-]{16,1024}$/.test(authorizationCode)) return null
  if (typeof nonce !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(nonce)) return null
  return { identityToken, authorizationCode, nonce }
}

type AppleCredential = NonNullable<ReturnType<typeof parseNativeAppleCredential>>

function tokenClaims(value: string) {
  try {
    const parts = value.split('.')
    if (parts.length !== 3) return null
    const { iss, aud, sub, nonce, exp } = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'))
    return { iss, aud, sub, nonce, exp }
  } catch {
    return null
  }
}

export async function exchangeAppleCode(config: AppleConfig, credential: AppleCredential, fetcher = fetch) {
  const claims = tokenClaims(credential.identityToken)
  const digest = createHash('sha256').update(credential.nonce).digest('hex')
  if (!claims || claims.iss !== issuer || claims.aud !== config.clientId ||
      typeof claims.sub !== 'string' || !/^[A-Za-z0-9._-]{1,255}$/.test(claims.sub) ||
      claims.nonce !== digest || typeof claims.exp !== 'number' || claims.exp <= Date.now() / 1000) return null

  // Apple's token endpoint validates the one-use authorization code. Bind its
  // response to the supplied identity before passing that token to Supabase
  // for independent signature, audience and nonce verification.
  const result = await fetcher(`${issuer}/auth/token`, {
    method: 'POST',
    body: new URLSearchParams({
      client_id: config.clientId, client_secret: clientSecret(config),
      grant_type: 'authorization_code', code: credential.authorizationCode,
    }),
    cache: 'no-store', signal: AbortSignal.timeout(8000),
  })
  if (result.status === 400) {
    const failure = await result.json().catch(() => null) as { error?: string } | null
    if (failure?.error === 'invalid_grant') return null
  }
  if (!result.ok) throw new Error('Apple authorization unavailable')
  const response = await result.json() as { id_token?: string; refresh_token?: string }
  const exchange = typeof response.id_token === 'string' ? tokenClaims(response.id_token) : null
  if (!exchange || exchange.iss !== issuer || exchange.aud !== config.clientId || exchange.sub !== claims.sub) return null
  const refreshToken = response.refresh_token
  if (typeof refreshToken !== 'string' || !refreshToken || refreshToken.length > 4096) {
    throw new Error('Apple refresh credential unavailable')
  }
  return { subject: claims.sub as string, refreshToken }
}

export function sealNativeAppleToken(key: Buffer, userId: string, token: string) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(Buffer.from(`slipsurge-apple-sign-in-v1:${userId}`))
  const encrypted = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()])
  return [iv, cipher.getAuthTag(), encrypted].map(part => part.toString('base64url')).join('.')
}

export function openNativeAppleToken(key: Buffer, userId: string, stored: string) {
  const fields = stored.split('.')
  if (fields.length !== 3) throw new Error('Invalid stored Apple credential')
  const [iv, tag, encrypted] = fields.map(part => Buffer.from(part, 'base64url'))
  if (iv.length !== 12 || tag.length !== 16 || !encrypted.length) throw new Error('Invalid stored Apple credential')
  const decipher = createDecipheriv('aes-256-gcm', key, iv)
  decipher.setAAD(Buffer.from(`slipsurge-apple-sign-in-v1:${userId}`))
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8')
}

export async function revokeNativeAppleToken(config: AppleConfig, userId: string, stored: string, fetcher = fetch) {
  const result = await fetcher(`${issuer}/auth/revoke`, {
    method: 'POST',
    body: new URLSearchParams({
      client_id: config.clientId, client_secret: clientSecret(config),
      token: openNativeAppleToken(config.encryptionKey, userId, stored), token_type_hint: 'refresh_token',
    }),
    cache: 'no-store', signal: AbortSignal.timeout(8000),
  })
  if (!result.ok) throw new Error('Could not revoke the Apple credential')
}
