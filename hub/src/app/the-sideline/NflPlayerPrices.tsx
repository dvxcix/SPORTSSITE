'use client'

import { SelectField } from '@/components/ui/SelectField'
import { useState } from 'react'
import { BookLogo, bookName, normalizeVendor } from '@/components/BookLogo'
import { NflQuote, type NflQuoteSide } from '@/components/sideline/NflQuote'
import type { NflPlayerMarket } from '@/lib/nflOddsTypes'
import styles from './sidelineBoard.module.css'
import controls from './player-prices.module.css'

export function NflPlayerPrices({ markets, initialMarket = 'anytime_td' }: { markets: NflPlayerMarket[]; initialMarket?: string }) {
  const [market, setMarket] = useState(initialMarket), [book, setBook] = useState('all')
  const choices = [...new Map(markets.map(item => [item.propType, item.label])).entries()]
  const selected = market === 'all' ? 'all' : choices.some(([key]) => key === market) ? market : choices[0]?.[0] ?? 'all'
  const books = [...new Set(markets.filter(item => selected === 'all' || item.propType === selected).flatMap(item => item.offers.map(offer => normalizeVendor(offer.vendor))))].sort((a, b) => bookName(a).localeCompare(bookName(b)))
  const shown = markets.filter(item => selected === 'all' || item.propType === selected).map(item => ({ ...item, offers: item.offers.filter(offer => book === 'all' || normalizeVendor(offer.vendor) === book) })).filter(item => item.offers.length)
  return <section aria-label="NFL player prices">
    <div className={controls.toolbar}><label>Market<SelectField aria-label="NFL player price market" value={selected} onChange={event => setMarket(event.target.value)}><option value="all">All markets</option>{choices.map(([key, label]) => <option value={key} key={key}>{label}</option>)}</SelectField></label><label>Sportsbook<span>{book !== 'all' && <BookLogo vendor={book} size={20}/>}<SelectField aria-label="NFL player price sportsbook" value={book} onChange={event => setBook(event.target.value)}><option value="all">All sportsbooks</option>{[...new Set([...(book === 'all' ? [] : [book]), ...books])].map(vendor => <option value={vendor} key={vendor}>{bookName(vendor)}</option>)}</SelectField></span></label></div>
    <div className={styles.modalMarkets}>{shown.map(item => <article key={item.key}><header><strong>{item.label}</strong></header><div>{item.offers.map((offer, index) => <span className={styles.modalQuote} key={`${offer.vendor}:${offer.type}:${offer.line}:${index}`}><BookLogo vendor={offer.vendor} size={19}/><span className="sr-only">{bookName(offer.vendor)}</span><div>{(['odds', 'over', 'under'] as NflQuoteSide[]).filter(side => offer.current[side] != null || offer.opening?.[side] != null).map(side => <NflQuote key={side} offer={offer} side={side}/>)}</div></span>)}</div></article>)}{!shown.length && <p className={styles.noData}>No captured prices for this player, market and sportsbook.</p>}</div>
  </section>
}
