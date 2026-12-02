import { NextRequest, NextResponse } from 'next/server';
import { SPORTSBOOKS } from '../src/lib/sportsbooks';
import { REVIEW_DATE } from './database';
/** Illustrative local fixtures. Never used by deployed market handlers. */
export function reviewMarkets(request: NextRequest) {
  const q = request.nextUrl.searchParams,
    league = q.get('league') ?? 'nba',
    book = q.get('book') ?? 'all';
  const event = {
    id: 'review-' + league,
    league,
    date: REVIEW_DATE,
    start: REVIEW_DATE + 'T23:30:00Z',
    away: {
      id: league === 'nfl' ? 'KC' : 'BOS',
      name: league === 'nfl' ? 'Kansas City Chiefs' : 'Boston Celtics',
    },
    home: {
      id: league === 'nfl' ? 'BUF' : 'NYK',
      name: league === 'nfl' ? 'Buffalo Bills' : 'New York Knicks',
    },
  };
  const at = new Date().toISOString(),
    before = new Date(Date.now() - 60000).toISOString(),
    type = league === 'nfl' ? 'player_pass_yds' : 'player_points',
    player = league === 'nfl' ? 'Patrick Mahomes' : 'Jayson Tatum';
  const prices = (vendor: string, american = -110) => [
    {
      line: 'review-line',
      book: vendor,
      side: 'yes',
      american,
      decimal: 1.91,
      prob: 0.524,
      fee: vendor === 'kalshi' ? 0.02 : null,
      size: vendor === 'kalshi' ? 1200 : null,
      book_ts: Date.now() - 10000,
      since: Date.now() - 60000,
    },
    {
      line: 'review-line',
      book: vendor,
      side: 'no',
      american: -105,
      decimal: 1.95,
      prob: 0.512,
      fee: null,
      size: null,
      book_ts: null,
      since: Date.now() - 70000,
    },
  ];
  const rows = SPORTSBOOKS.filter(
    (item) => item.bestbook && (book === 'all' || book === item.key),
  ).map((item) => ({
    id: 'review-line:' + item.key,
    lineId: 'review-line',
    vendor: item.key,
    type,
    period: 'full',
    team: event.away.id,
    player,
    line: league === 'nfl' ? 249.5 : 25.5,
    outcomes: [
      { side: 'yes', name: 'Over' },
      { side: 'no', name: 'Under' },
    ],
    prices: prices(item.bestbook!),
    observedAt: at,
    changedAt: before,
    firstObservedAt: before,
  }));
  const history = [
    {
      at: before,
      removed: false,
      prices: prices(
        SPORTSBOOKS.find((item) => item.key === book)?.bestbook ?? 'fd',
        110,
      ),
    },
    {
      at,
      removed: false,
      prices: prices(
        SPORTSBOOKS.find((item) => item.key === book)?.bestbook ?? 'fd',
      ),
    },
  ];
  return NextResponse.json(
    q.get('history')
      ? { event, history }
      : !q.get('event')
        ? { events: [event] }
        : {
            event,
            rows,
            total: rows.length,
            page: 0,
            pageSize: 100,
            types: [type],
            periods: ['full'],
            available: true,
            observedAt: at,
            mode: q.get('mode') ?? 'pregame',
          },
    { headers: { 'X-SlipSurge-Review': 'local-fixtures-only' } },
  );
}
