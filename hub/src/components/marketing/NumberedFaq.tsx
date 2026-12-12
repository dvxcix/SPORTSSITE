'use client'

// Adapted from the licensed beUI Pro faq-numbered block for SlipSurge's real FAQ content.
import { useId, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { motion, useReducedMotion } from 'motion/react'
import { Plus } from 'lucide-react'
import styles from './NumberedFaq.module.css'

export function NumberedFaq({ items }: { items: readonly { q: string; a: ReactNode }[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null)
  const baseId = useId()
  const reduce = useReducedMotion()

  return <div className={styles.list} data-beui-block="faq-numbered">
    {items.map(({ q, a }, index) => {
      const open = openIndex === index
      const triggerId = `${baseId}-${index}-trigger`
      const contentId = `${baseId}-${index}-answer`
      return <motion.article key={q} layout="position" className={styles.item} data-open={open || undefined} transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 360, damping: 34 }}>
        <h3 className={styles.question}>
          <Button variant="ghost" type="button" id={triggerId} aria-expanded={open} aria-controls={contentId} onClick={() => setOpenIndex(open ? null : index)}>
            <span className={styles.index} aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
            <span>{q}</span>
            <Plus size={18} className={styles.plus} aria-hidden="true" />
          </Button>
        </h3>
        <section id={contentId} aria-labelledby={triggerId} aria-hidden={!open} inert={!open} className={styles.answer}>
          <div><div className={styles.copy}>{a}</div></div>
        </section>
      </motion.article>
    })}
  </div>
}
