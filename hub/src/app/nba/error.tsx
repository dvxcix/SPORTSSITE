'use client'
import { Pressable } from '@/components/ui/Pressable'
export default function NbaError({ reset }: { reset: () => void }) { return <div className="mx-auto max-w-xl px-4 py-16 text-center"><h1 className="text-xl font-bold">NBA profile unavailable</h1><p className="mt-3 text-sm text-[var(--text-2)]">The data could not load. Please try again.</p><Pressable onClick={reset} className="mt-5 rounded-lg bg-[var(--accent-fill)] px-5 py-3 font-bold text-[var(--accent-fg)]">Try again</Pressable></div> }
