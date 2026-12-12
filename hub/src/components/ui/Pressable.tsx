'use client'

import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { motion, useReducedMotion, type HTMLMotionProps } from 'motion/react'
import { SPRING_PRESS } from '@/lib/ease'

/** BEUI press feedback for existing controls, preserving all native attributes
 * and their implicit browser type, dimensions, layout and form behavior. */
export const Pressable = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement>>(function Pressable(props, ref) {
  const reduced = useReducedMotion()
  return <motion.button {...props as HTMLMotionProps<'button'>} ref={ref} whileTap={reduced ? undefined : { scale:.985 }} transition={SPRING_PRESS}/>
})
