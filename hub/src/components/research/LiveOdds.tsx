'use client';

import { useLayoutEffect, useRef, type ReactNode } from 'react';
import styles from './LiveOdds.module.css';
import { DigitSwap } from '@/components/motion/digit-swap';

/** Animate a changed quote only. No requests, counters, or initial-load pulse. */
export function LiveOdds({
  value,
  identity,
  children,
}: {
  value: number | null | undefined;
  identity: string;
  children?: ReactNode;
}) {
  const node = useRef<HTMLSpanElement>(null);
  const previous = useRef({ value, identity });
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = { value, identity };
    const element = node.current;
    const valid = (odds: number | null | undefined): odds is number =>
      odds != null && Number.isFinite(odds) && Math.abs(odds) >= 100;
    if (
      !element ||
      before.identity !== identity ||
      before.value === value ||
      !valid(before.value) ||
      !valid(value)
    )
      return;
    const probability = (odds: number) =>
      odds > 0 ? 100 / (odds + 100) : -odds / (-odds + 100);
    const direction =
      probability(value) > probability(before.value)
        ? 'shortened'
        : 'lengthened';
    element.dataset.oddsChange = direction;
    const reduced = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    const animation =
      !reduced &&
      element.animate?.(
        [
          {
            backgroundColor: `color-mix(in srgb, var(--${direction === 'shortened' ? 'green' : 'red'}) 24%, transparent)`,
          },
          { backgroundColor: 'transparent' },
        ],
        { duration: 1400, easing: 'ease-out' },
      );
    return () => {
      if (animation) animation.cancel();
      delete element.dataset.oddsChange;
    };
  }, [value, identity]);
  return (
    <span
      ref={node}
      className={styles.value}
      data-live-odds={identity}
      data-odds-value={value ?? ''}
    >
      {children ??
        (value == null ? '—' : <DigitSwap value={value > 0 ? '+' + value : String(value)}/>)}
    </span>
  );
}
