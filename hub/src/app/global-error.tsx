'use client'
import './framework.css'
import {ThemeProvider} from '@/components/theme/ThemeProvider'
import {ThemeToggle} from '@/components/theme/ThemeToggle'
import {PageState} from '@/components/layout/PageState'

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en" className="dark" data-theme="dark" suppressHydrationWarning>
      <body style={{ margin: 0, background: 'var(--bg)', color: 'var(--text-1)', fontFamily: 'Geist, Arial, sans-serif' }}>
       <ThemeProvider>
        <main style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: '20px 12px' }}>
          <div style={{width:'min(100%,720px)'}}><div style={{display:'flex',justifyContent:'flex-end',paddingInline:16}}><ThemeToggle full/></div><PageState kind="error" title="We could not load the app" message="Retry the request to get back in." actionLabel="Try again" onAction={reset}/></div>
        </main>
       </ThemeProvider>
      </body>
    </html>
  )
}
