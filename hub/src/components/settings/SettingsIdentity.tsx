'use client'

import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { MemberAvatar } from '@/components/social/MemberAvatar'

export function SettingsIdentity() {
  const { profile } = useAuth()
  if (!profile) return null
  return <Link href="/settings/profile" className="ss-settings-identity">
    <MemberAvatar src={profile.avatar_url} name={profile.display_name || profile.username} size={56} ringStyle={profile.avatar_ring_style} ringColor={profile.avatar_ring_color}/>
    <span><strong>{profile.display_name || profile.username}</strong><small>@{profile.username}</small></span>
    <ChevronRight size={18} aria-hidden="true"/>
  </Link>
}
