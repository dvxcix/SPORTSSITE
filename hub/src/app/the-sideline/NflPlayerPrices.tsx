'use client'

import { SelectField } from '@/components/ui/SelectField'
import { useState } from 'react'
import { BookLogo, bookName, normalizeVendor } from '@/components/BookLogo'
import { NflQuote, priceMarketName, touchdownCount, type NflQuoteSide } from '@/components/sideline/NflQuote'
import type { NflPlayerMarket } from '@/lib/nflOddsTypes'
import { QuoteObserved } from '@/components/research/QuoteObserved'
import { Pressable } from '@/components/ui/Pressable'
import controls from './player-prices.module.css'

function marketTitle(label: string) {
  return label.replace(/^./, c => c.toUpperCase()).replace(/\btd(s)?\b/gi, (_, plural) => plural ? 'TDs' : 'TD')
}

function priceHeading(item: NflPlayerMarket) {
  if (item.propType === 'anytime_td' && item.offers.every(offer => offer.type === 'milestone' && offer.line === item.line)) {
    const count = touchdownCount(item.line)
    if (count != null) return count === 1 ? 'Anytime touchdown' : count + '+ touchdowns'
  }
  return marketTitle(priceMarketName(item.propType, item.label))
}

export function NflPlayerPrices({ markets, initialMarket = 'anytime_td' }: { markets: NflPlayerMarket[]; initialMarket?: string }) {
  const [market, setMarket] = useState(initialMarket), [book, setBook] = useState('all')
  const choices = [...new Map(markets.map(item => [item.propType, item.label])).entries()]
  const selected = market === 'all' ? 'all' : choices.some(([key]) => key === market) ? market : choices[0]?.[0] ?? 'all'
  const books = [...new Set(markets.filter(item => selected === 'all' || item.propType === selected).flatMap(item => item.offers.map(offer => normalizeVendor(offer.vendor))))].sort((a, b) => bookName(a).localeCompare(bookName(b)))
  const shown = markets.filter(item => selected === 'all' || item.propType === selected).map(item => ({ ...item, offers: item.offers.filter(offer => book === 'all' || normalizeVendor(offer.vendor) === book) })).filter(item => item.offers.length)
  return <section aria-label="NFL player prices">
    <div className={controls.toolbar}><label>Market<SelectField aria-label="NFL player price market" value={selected} onChange={event => setMarket(event.target.value)}><option value="all">All markets</option>{choices.map(([key, label]) => <option value={key} key={key}>{marketTitle(priceMarketName(key, label))}</option>)}</SelectField></label><label>Sportsbook<SelectField aria-label="NFL player price sportsbook" branding="book" value={book} onChange={event => setBook(event.target.value)}><option value="all">All sportsbooks</option>{[...new Set([...(book === 'all' ? [] : [book]), ...books])].map(vendor => <option value={vendor} key={vendor}>{bookName(vendor)}</option>)}</SelectField></label></div>
    <div className={controls.markets}>
      {shown.map(item => <article key={item.key}>
        <h3>{priceHeading(item)}</h3>
        {item.offers.map((offer, index) => {
          const sides = (['odds', 'over', 'under'] as NflQuoteSide[]).filter(side => offer.current[side] != null || offer.opening?.[side] != null)
          return <div className={controls.offer} data-pair={sides.length > 1 || undefined} key={offer.vendor+':'+offer.type+':'+offer.line+':'+index}>
            <div className={controls.book}>
              <BookLogo vendor={offer.vendor} size={22}/>
              <strong>{bookName(offer.vendor)}</strong>
              {!offer.isOpeningOnly && <QuoteObserved at={offer.updatedAt}/>}
            </div>
            {sides.map(side => <NflQuote key={side} offer={offer} side={side} propType={item.propType} showTime={false}/>)}
          </div>
        })}
      </article>)}
      {!shown.length && <div className={controls.empty}>
        <span role="status">No captured prices {book === 'all' ? 'for this market' : 'from '+bookName(book)+' for this market'}.</span>
        {book !== 'all' && books.length > 0 && <Pressable type="button" onClick={()=>setBook('all')}>Show all sportsbooks</Pressable>}
      </div>}
    </div>
  </section>
}
