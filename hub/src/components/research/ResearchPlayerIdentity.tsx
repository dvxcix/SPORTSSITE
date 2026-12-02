import type { CSSProperties, ReactNode } from 'react'
import styles from './ResearchPlayerIdentity.module.css'

/** Shared portrait card from the native research screens; data stays with callers. */
export function ResearchPlayerIdentity({ name, meta, artwork, children, primary, secondary, className = '' }: { name:string;meta:ReactNode;artwork:ReactNode;children?:ReactNode;primary:string;secondary?:string|null;className?:string }) {
  return <div className={`${styles.identity} ${className}`} style={{'--identity-primary':primary,'--identity-secondary':secondary??primary} as CSSProperties}>
    <div className={styles.artwork}>{artwork}</div><div className={styles.copy}><div className={styles.meta}>{meta}</div><h2>{name}</h2><div className={styles.context}>{children}</div></div>
  </div>
}
