'use client'

import Link from 'next/link'
import { ArrowUpRight } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { MemberAvatar } from '@/components/social/MemberAvatar'
import { SafeImage } from '@/components/ui/SafeImage'
import styles from './SettingsShell.module.css'

export function SettingsIdentity() {
  const { profile, loading } = useAuth()
  if (!profile) return loading ? <div className={styles.placeholder} aria-hidden="true" /> : null
  const name = profile.display_name || profile.username
  return <Link href={profile.username ? `/profile/${encodeURIComponent(profile.username)}` : '/settings/profile'}
    className={styles.identity}>
    <span className={styles.cover} aria-hidden="true">
      <SafeImage src={profile.banner_url} alt="" loading="eager" />
    </span>
    <MemberAvatar src={profile.avatar_url} name={name} size={64}
      ringStyle={profile.avatar_ring_style} ringColor={profile.avatar_ring_color} />
    <span className={styles.identityText}>
      <strong>{name}</strong>
      {profile.username && <small>@{profile.username}</small>}
    </span>
    <span className={styles.profileAction}><span>{profile.username ? 'View profile' : 'Edit profile'}</span><ArrowUpRight size={17} aria-hidden="true"/></span>
  </Link>
}
