'use client'

import { useState } from 'react'
import { BookLogo, bookName } from '@/components/BookLogo'
import { QuoteObserved } from '@/components/research/QuoteObserved'
import { nbaCurrentQuotes } from '@/lib/nbaQuoteSelection'
import { nbaReference, nbaTarget, PAINT_MARKETS, type PaintBoard, type PaintMarket, type PaintPlayer } from '@/lib/nbaPaint'
import { PaintBookSelect } from './PaintEntitySelect'
import { PaintPickActions } from './PaintPickActions'
import { PaintPrice } from './PaintPrice'
import styles from './paint.module.css'
import comparison from './comparison-prices.module.css'

export function PaintComparisonPrices({ players, board, market, side, book, onBookChange }: { players: PaintPlayer[]; board: PaintBoard; market: PaintMarket; side: 'over' | 'under'; book: string; onBookChange: (book:string)=>void }) {
  const [selected, setBook] = useState(book)
  const quotes = players.map(player => nbaCurrentQuotes(player.props, market, selected, side))
  const available = [...new Set(players.flatMap(player => nbaCurrentQuotes(player.props, market, 'all', side).map(offer => offer.vendor)))].sort((a, b) => bookName(a).localeCompare(bookName(b)))
  const books = selected === 'all' ? available : [selected]
  const label = PAINT_MARKETS.find(item => item.key === market)?.label ?? market
  return <section className={comparison.section} aria-label="Compared player prices">
    <div className={comparison.heading}><div><h3>{label} prices</h3><p>Each book’s posted line · {side === 'over' ? 'Over / Yes' : 'Under / No'}</p></div><PaintBookSelect label="Comparison sportsbook" value={selected} books={available} onChange={value=>{setBook(value);onBookChange(value)}}/></div>
    <div className={styles.comparison} role="region" aria-label="NBA player price comparison" tabIndex={0}><table><caption className="sr-only">Current source prices and observation times for compared players. Lines can differ by book.</caption><thead><tr><th>Sportsbook</th>{players.map(player => <th scope="col" key={player.id}>{player.first_name} {player.last_name}</th>)}</tr></thead><tbody>{books.map(vendor => <tr key={vendor}><th scope="row"><span className={comparison.book}><BookLogo vendor={vendor} size={24}/>{bookName(vendor)}</span></th>{players.map((player, index) => {
      const offer = nbaReference(quotes[index], market, vendor, side)
      return <td key={player.id}>{offer ? <div className={comparison.quote}><strong>{nbaTarget(offer, side)}</strong><PaintPrice offer={offer} side={side}/><QuoteObserved at={offer.updated_at}/><PaintPickActions player={player} offer={offer} side={side} game={board.game}/></div> : <span className={comparison.empty}>Not quoted</span>}</td>
    })}</tr>)}</tbody></table></div>
    {!books.length && <p className={comparison.empty}>No current quotes for these players and this market.</p>}
  </section>
}
