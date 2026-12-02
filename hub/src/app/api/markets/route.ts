import { NextRequest, NextResponse } from 'next/server';
import { requireTier } from '@/lib/requireTier';
import { requirePaintAccess } from '@/lib/paintAccess';
import { requireNflAccess } from '@/lib/nflAccess';
import { createAdminClient } from '@/lib/supabase/admin';
import { readBestBookView } from '@/lib/bestbookServer';
import {
  BESTBOOK_LEAGUES,
  bestbookEventMatches,
  bestbookPriceTime,
  bestbookVendor,
  validBestBookEvent,
  type BestBookEvent,
  type BestBookLeague,
} from '@/lib/bestbook';
import { SPORTSBOOKS } from '@/lib/sportsbooks';
import { getPaintSchedule } from '@/lib/nbaPaintData';
import { getNbaOddsGame } from '@/lib/nbaOddsClockData';
import { nbaGameStart } from '@/lib/nbaOddsMode';
import { getSidelineGames } from '@/app/the-sideline/data';
import { sharedNflOddsBoardClocks } from '@/lib/nflOddsBoardClock';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;
async function verifiedCutoff(event: BestBookEvent) {
  if (event.league === 'nba') {
    const schedule = await getPaintSchedule(event.date, true);
    const match = schedule.games.filter((game) =>
      bestbookEventMatches(event, {
        league: 'nba',
        date: game.date,
        away: game.visitor_team.abbreviation,
        home: game.home_team.abbreviation,
      }),
    );
    if (match.length !== 1) return null;
    const game = await getNbaOddsGame(match[0]),
      start = nbaGameStart(game);
    return start == null ? null : new Date(start).toISOString();
  }
  if (event.league === 'nfl') {
    const schedule = await getSidelineGames(event.date);
    const match = schedule.games.filter((game) =>
      bestbookEventMatches(event, {
        league: 'nfl',
        date: game.gameday,
        away: game.away.abbr,
        home: game.home.abbr,
      }),
    );
    if (match.length !== 1) return null;
    const proof = await sharedNflOddsBoardClocks(event.date, match);
    return (
      proof.clocks.find((clock) => clock.id === match[0].id)?.cutoff ?? null
    );
  }
  return event.start;
}
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams,
    day = params.get('date'),
    league = params.get('league') ?? 'nba',
    eventId = params.get('event'),
    book = params.get('book') ?? 'all',
    type = params.get('type') ?? 'all',
    period = params.get('period') ?? 'all',
    player = params.get('player') ?? '',
    history = params.get('history'),
    page = Number(params.get('page') ?? '0'),
    mode = params.get('mode') === 'live' ? 'live' : 'pregame';
  if (
    day &&
    (!/^\d{4}-\d{2}-\d{2}$/.test(day) ||
      !Number.isFinite(Date.parse(day)) ||
      new Date(day).toISOString().slice(0, 10) !== day)
  )
    return NextResponse.json({ error: 'Choose a valid date' }, { status: 400 });
  if (
    !BESTBOOK_LEAGUES.includes(league as BestBookLeague) ||
    !Number.isSafeInteger(page) ||
    page < 0 ||
    page > 5000 ||
    player.length > 120 ||
    (eventId != null && eventId.length > 200) ||
    !/^all$|^[a-z0-9_]{1,40}$/.test(book) ||
    !/^all$|^[a-z0-9_]{1,80}$/.test(type) ||
    !/^all$|^[a-z0-9]{1,24}$/.test(period) ||
    (history != null && history.length > 400)
  )
    return NextResponse.json(
      { error: 'Choose valid market filters' },
      { status: 400 },
    );
  const gate =
    league === 'nba'
      ? await requirePaintAccess()
      : league === 'nfl'
        ? await requireNflAccess()
        : await requireTier('ultimate');
  if (gate.error) return gate.error;
  if ('isPublicPreview' in gate && gate.isPublicPreview)
    return NextResponse.json(
      { error: 'Sign in for all markets' },
      { status: 401 },
    );
  const headers = { 'Cache-Control': 'private, no-store' };
  try {
    const admin = createAdminClient();
    let catalog = admin
      .from('bestbook_events')
      .select('payload,received_at,live,start_at')
      .eq('league', league);
    catalog = eventId
      ? catalog.eq('id', eventId)
      : day
        ? catalog.eq('game_date', day)
        : catalog.gte(
            'game_date',
            new Date(Date.now() - 86400000).toLocaleDateString('en-CA', {
              timeZone: 'America/New_York',
            }),
          );
    const result = await catalog
      .order('game_date')
      .limit(200)
      .abortSignal(AbortSignal.timeout(10000));
    if (result.error) throw new Error('Market catalog unavailable');
    const events = (result.data ?? [])
      .filter((row) => validBestBookEvent(row.payload))
      .map((row) => ({
        ...(row.payload as BestBookEvent),
        start: row.start_at ?? (row.payload as BestBookEvent).start,
      }));
    if (!eventId)
      return NextResponse.json(
        {
          events,
          books: SPORTSBOOKS.map(({ key, label, kind }) => ({
            key,
            label,
            kind,
          })),
        },
        { headers },
      );
    const matches = events.filter((event) => event.id === eventId);
    if (matches.length !== 1)
      return NextResponse.json(
        { error: 'Game not found' },
        { status: 404, headers },
      );
    const event = matches[0],
      cutoff = await verifiedCutoff(event);
    if (!cutoff)
      return NextResponse.json(
        {
          event,
          rows: [],
          total: 0,
          available: false,
          reason: 'Game start could not be verified',
        },
        { headers },
      );
    const view = await readBestBookView(
      {
        league: event.league,
        date: event.date,
        away: event.away.id,
        home: event.home.id,
        cutoff,
      },
      { book: book === 'all' ? undefined : book, mode },
    );
    const stop = Math.min(
        Date.parse(cutoff),
        Date.parse(event.start ?? cutoff),
      ),
      frozen = mode === 'pregame' && Date.now() >= stop;
    if (mode === 'live' && Date.now() < stop)
      return NextResponse.json(
        {
          event,
          rows: [],
          total: 0,
          available: false,
          frozen: false,
          mode,
          reason: 'Live prices appear after the game starts.',
        },
        { headers },
      );
    if (history) {
      const rawBook = SPORTSBOOKS.find(
        (candidate) => candidate.key === book,
      )?.bestbook;
      const rows = await admin
        .rpc('read_bestbook_price_history', {
          p_event_id: eventId,
          p_line_id: history,
          p_before: frozen ? new Date(stop).toISOString() : null,
          p_after: mode === 'live' ? new Date(stop).toISOString() : null,
          p_book: rawBook ?? null,
        })
        .abortSignal(AbortSignal.timeout(10000));
      if (rows.error) throw new Error('Price history unavailable');
      return NextResponse.json(
        { event, history: rows.data ?? [], frozen, mode },
        { headers },
      );
    }
    if (!view)
      return NextResponse.json(
        {
          event,
          rows: [],
          total: 0,
          available: false,
          frozen,
          mode,
          reason: 'Fresh prices are unavailable',
        },
        { headers },
      );
    const types = [
        ...new Set(view.lines.map((row) => row.payload.type)),
      ].sort(),
      periods = [
        ...new Set(view.lines.map((row) => row.payload.period)),
      ].sort();
    const matching = view.lines.filter(
      (row) =>
        (type === 'all' || row.payload.type === type) &&
        (period === 'all' || row.payload.period === period) &&
        (!player ||
          (row.payload.player?.name ?? row.payload.team ?? '')
            .toLowerCase()
            .includes(player.toLowerCase())),
    );
    const rows = matching.flatMap((row) =>
      [...new Set(row.payload.prices.map((price) => price.book))].flatMap(
        (rawBook) => {
          const vendor = bestbookVendor(rawBook);
          if (!vendor || (book !== 'all' && vendor !== book)) return [];
          const prices = row.payload.prices.filter(
            (price) =>
              price.book === rawBook &&
              bestbookPriceTime(price) != null &&
              (mode !== 'live' || bestbookPriceTime(price)! >= stop),
          );
          if (!prices.length) return [];
          return [
            {
              id: row.payload.id + ':' + rawBook,
              lineId: row.payload.id,
              vendor,
              type: row.payload.type,
              period: row.payload.period,
              team: row.payload.player?.team ?? row.payload.team,
              player: row.payload.player?.name ?? null,
              line: row.payload.line,
              outcomes: row.payload.outcomes,
              prices,
              observedAt: view.frozen ? row.observed_at : view.observedAt,
              changedAt: row.changed_at,
              firstObservedAt: row.first_observed_at,
            },
          ];
        },
      ),
    );
    const size = 100;
    return NextResponse.json(
      {
        event,
        books: SPORTSBOOKS.map(({ key, label, kind }) => ({
          key,
          label,
          kind,
        })),
        types,
        periods,
        rows: rows.slice(page * size, (page + 1) * size),
        total: rows.length,
        page,
        pageSize: size,
        available: true,
        frozen: view.frozen,
        observedAt: view.observedAt,
        mode,
      },
      { headers },
    );
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : '';
    const reason = message.startsWith('BestBook view cache')
      ? 'view-cache'
      : message === 'BestBook prices unavailable'
        ? 'quote-read'
        : message === 'BestBook event state unavailable'
          ? 'event-read'
          : message === 'Market catalog unavailable'
            ? 'catalog-read'
            : message === 'Price history unavailable'
              ? 'history-read'
              : 'schedule-or-cache';
    console.warn('[markets]', { reason });
    return NextResponse.json(
      { error: 'Markets could not refresh. Try again.' },
      { status: 503, headers },
    );
  }
}
