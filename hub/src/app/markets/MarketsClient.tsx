'use client';
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, History, RefreshCw, X } from 'lucide-react';
import { BookLogo, bookName } from '@/components/BookLogo';
import { SPORTSBOOKS } from '@/lib/sportsbooks';
import {
  BESTBOOK_LEAGUES,
  BESTBOOK_MARKETS,
  type BestBookEvent,
  type BestBookPrice,
} from '@/lib/bestbook';
import { sportTeamLogoUrl } from '@/lib/sportTeamArtwork';
import { SafeImage } from '@/components/ui/SafeImage';
import { ResearchLineChart } from '@/components/research/ResearchLineChart';
import { watchBookUpdates } from '@/lib/watchBookUpdates';
import styles from './markets.module.css';

type Row = {
  id: string;
  lineId: string;
  vendor: string;
  type: string;
  period: string;
  team: string | null;
  player: string | null;
  line: number | null;
  outcomes: { side: string; name: string }[];
  prices: BestBookPrice[];
  observedAt: string;
  changedAt: string;
  firstObservedAt: string;
};
type Data = {
  events?: BestBookEvent[];
  event?: BestBookEvent;
  rows?: Row[];
  types?: string[];
  periods?: string[];
  total?: number;
  pageSize?: number;
  available?: boolean;
  frozen?: boolean;
  observedAt?: string;
  reason?: string;
  error?: string;
};
type Observation = {
  at: string;
  removed: boolean;
  prices: BestBookPrice[];
  firstObservedAt: string;
};
const odds = (value: number) => (value > 0 ? '+' + value : String(value));
const title = (key: string) =>
  BESTBOOK_MARKETS[key]?.label ??
  key
    .replace(/^player_/, '')
    .replaceAll('_', ' ')
    .replace(/^\w/, (c) => c.toUpperCase());
const periods: Record<string, string> = {
  full: 'Full game',
  '1h': '1st half',
  '2h': '2nd half',
  '1q': '1st quarter',
  '2q': '2nd quarter',
  '3q': '3rd quarter',
  '4q': '4th quarter',
  reg: 'Regulation',
  rt: 'Regulation',
  m1: 'Opening minute',
  m3: 'Opening 3 minutes',
  m4: 'Opening 4 minutes',
  eh: 'Each half',
  eq: 'Each quarter',
  t3: 'After 3 quarters',
  '1p': '1st period',
  '2p': '2nd period',
  '3p': '3rd period',
};
const time = (value: string) =>
  new Date(value).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  });
export function MarketsClient({
  primaryBook = null,
}: { primaryBook?: string | null } = {}) {
  const params = useSearchParams(),
    [date, setDate] = useState(
      () =>
        params.get('date') ??
        new Date().toLocaleDateString('en-CA', {
          timeZone: 'America/New_York',
        }),
    ),
    [league, setLeague] = useState(() => params.get('league') ?? 'nba'),
    [events, setEvents] = useState<BestBookEvent[]>([]),
    [eventId, setEventId] = useState(() => params.get('event') ?? ''),
    [book, setBook] = useState(
      () => params.get('book') ?? primaryBook ?? 'all',
    ),
    [type, setType] = useState('all'),
    [period, setPeriod] = useState('all'),
    [player, setPlayer] = useState(''),
    [page, setPage] = useState(0),
    [mode, setMode] = useState<'pregame' | 'live'>('pregame'),
    [data, setData] = useState<Data | null>(null),
    [error, setError] = useState(''),
    [access, setAccess] = useState(false),
    [loading, setLoading] = useState(true),
    [refreshing, setRefreshing] = useState(false),
    [revision, setRevision] = useState(0),
    [history, setHistory] = useState<{
      row: Row;
      values: Observation[];
      loading: boolean;
      error: string;
    } | null>(null);
  const initialMatch = params.get('match') ?? '';
  const resetScope = () => {
    setLoading(true);
    setRefreshing(false);
    setAccess(false);
    setError('');
    setData(null);
    setHistory(null);
  };
  useEffect(() => {
    const controller = new AbortController();
    void fetch('/api/markets?' + new URLSearchParams({ league, date }), {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then(async (response) => {
        if (!response.ok) {
          setAccess(response.status === 401 || response.status === 403);
          throw new Error(
            response.status === 401
              ? 'Sign in to explore markets.'
              : response.status === 403
                ? 'This league requires Ultimate access.'
                : 'The game list could not load.',
          );
        }
        const next = (await response.json()) as Data;
        if (controller.signal.aborted) return;
        setRefreshing(false);
        setEvents(next.events ?? []);
        setEventId((current) =>
          next.events?.some((event) => event.id === current)
            ? current
            : (next.events?.find(
                (event) => event.away.id + '@' + event.home.id === initialMatch,
              )?.id ??
              next.events?.[0]?.id ??
              ''),
        );
        setPage(0);
      })
      .catch((error) => {
        if (!controller.signal.aborted) setError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [league, date, revision, initialMatch]);
  const query = useCallback(
    () =>
      new URLSearchParams({
        league,
        event: eventId,
        book,
        type,
        period,
        player,
        page: String(page),
        mode,
      }),
    [league, eventId, book, type, period, player, page, mode],
  );
  useEffect(() => {
    if (!eventId || !events.some((event) => event.id === eventId)) return;
    const controller = new AbortController();
    let busy = false;
    const load = async () => {
      if (busy || document.visibilityState === 'hidden') return;
      busy = true;
      setRefreshing(true);
      try {
        const response = await fetch('/api/markets?' + query(), {
          signal: controller.signal,
          cache: 'no-store',
        });
        const next = (await response.json()) as Data;
        if (!response.ok)
          throw new Error(next.error ?? 'Markets could not refresh.');
        if (!controller.signal.aborted) {
          setData(next);
          setError('');
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setError(
            error instanceof Error
              ? error.message
              : 'Markets could not refresh.',
          );
          setData((current) => ({
            ...current,
            rows: [],
            total: 0,
            available: false,
            reason: 'Fresh prices could not be confirmed. Retry to continue.',
          }));
        }
      } finally {
        busy = false;
        if (!controller.signal.aborted) setRefreshing(false);
      }
    };
    void load();
    const timer = setInterval(() => void load(), 15000);
    const stopUpdates = watchBookUpdates(
      league as (typeof BESTBOOK_LEAGUES)[number],
      load,
    );
    const resume = () => void load();
    document.addEventListener('visibilitychange', resume);
    return () => {
      controller.abort();
      clearInterval(timer);
      stopUpdates();
      document.removeEventListener('visibilitychange', resume);
    };
  }, [eventId, events, query, revision, league]);
  async function showHistory(row: Row) {
    setHistory({ row, values: [], loading: true, error: '' });
    try {
      const request = query();
      request.set('history', row.lineId);
      request.set('book', row.vendor);
      const response = await fetch('/api/markets?' + request, {
        cache: 'no-store',
      });
      if (!response.ok) throw new Error('Price history could not load.');
      const value = await response.json();
      setHistory((current) =>
        current?.row.id === row.id
          ? { row, values: value.history, loading: false, error: '' }
          : current,
      );
    } catch {
      setHistory((current) =>
        current?.row.id === row.id
          ? {
              ...current,
              loading: false,
              error: 'Price history could not load.',
            }
          : current,
      );
    }
  }
  const selected = data?.event ?? events.find((event) => event.id === eventId),
    total = data?.total ?? 0,
    size = data?.pageSize ?? 100;
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <Link
            href={league === 'nfl' ? '/the-sideline' : '/the-paint'}
            className={styles.back}
          >
            <ArrowLeft size={16} />
            Research
          </Link>
          <h1>All markets</h1>
        </div>
        <button
          type="button"
          className={styles.refresh}
          onClick={() => {
            resetScope();
            setRevision((value) => value + 1);
          }}
          disabled={refreshing}
          aria-label="Refresh markets"
        >
          <RefreshCw
            size={18}
            className={refreshing ? styles.spinning : undefined}
          />
          <span>Refresh</span>
        </button>
      </header>
      <div className={styles.controls}>
        <label>
          League
          <select
            value={league}
            onChange={(event) => {
              resetScope();
              setLeague(event.target.value);
              setEventId('');
              setType('all');
              setPeriod('all');
              setHistory(null);
            }}
          >
            {BESTBOOK_LEAGUES.map((value) => (
              <option key={value} value={value}>
                {value.toUpperCase()}
              </option>
            ))}
          </select>
        </label>
        <label>
          Date
          <input
            type="date"
            value={date}
            onChange={(event) => {
              resetScope();
              setDate(event.target.value);
              setEventId('');
              setHistory(null);
            }}
          />
        </label>
        <label className={styles.gameSelect}>
          Game
          <select
            aria-label="Market game"
            value={eventId}
            onChange={(event) => {
              setEventId(event.target.value);
              setPage(0);
              setHistory(null);
            }}
          >
            <option value="">
              {loading ? 'Loading games…' : 'Choose a game'}
            </option>
            {events.map((event) => (
              <option key={event.id} value={event.id}>
                {event.away.name} @ {event.home.name} · {event.date}
              </option>
            ))}
          </select>
        </label>
        <label>
          Sportsbook
          <div className={styles.bookField}>
            <BookLogo vendor={book} size={23} />
            <select
              value={book}
              onChange={(event) => {
                setBook(event.target.value);
                setPage(0);
              }}
            >
              <option value="all">All books</option>
              {SPORTSBOOKS.map((book) => (
                <option key={book.key} value={book.key}>
                  {book.label}
                </option>
              ))}
            </select>
          </div>
        </label>
      </div>
      {error && (
        <div role="alert" className={styles.notice}>
          {error}
          {access && <Link href="/pricing">View access</Link>}
        </div>
      )}
      {selected && (
        <section className={styles.matchup} aria-label="Selected matchup">
          <div className={styles.teams}>
            {[selected.away, selected.home].map((team, index) => (
              <span key={team.id}>
                {index > 0 && <small>at</small>}
                {sportTeamLogoUrl(league, team.id) && (
                  <SafeImage
                    src={sportTeamLogoUrl(league, team.id)!}
                    alt=""
                    width={34}
                    height={34}
                  />
                )}
                <b>{team.id}</b>
              </span>
            ))}
          </div>
          <div className={styles.mode} role="group" aria-label="Market phase">
            <button
              type="button"
              aria-pressed={mode === 'pregame'}
              onClick={() => {
                setMode('pregame');
                setPage(0);
                setHistory(null);
              }}
            >
              Pregame
            </button>
            <button
              type="button"
              aria-pressed={mode === 'live'}
              onClick={() => {
                setMode('live');
                setPage(0);
                setHistory(null);
              }}
            >
              Live
            </button>
          </div>
          <span className={styles.timestamp}>
            {data?.frozen
              ? 'Saved pregame'
              : data?.available
                ? 'Prices observed'
                : 'Prices unavailable'}
            {data?.observedAt && (
              <time dateTime={data.observedAt}>{time(data.observedAt)}</time>
            )}
          </span>
        </section>
      )}
      <div className={styles.filters}>
        <label>
          Market
          <select
            value={type}
            onChange={(event) => {
              setType(event.target.value);
              setPage(0);
            }}
          >
            <option value="all">All markets</option>
            {data?.types?.map((type) => (
              <option key={type} value={type}>
                {title(type)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Period
          <select
            value={period}
            onChange={(event) => {
              setPeriod(event.target.value);
              setPage(0);
            }}
          >
            <option value="all">All periods</option>
            {data?.periods?.map((period) => (
              <option key={period} value={period}>
                {periods[period] ?? period}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.search}>
          Player or team
          <input
            value={player}
            onChange={(event) => {
              setPlayer(event.target.value);
              setPage(0);
            }}
            placeholder="Find a player"
            maxLength={120}
          />
        </label>
      </div>
      {history && (
        <section className={styles.history} aria-label="Selected price history">
          <div className={styles.historyHeading}>
            <BookLogo vendor={history.row.vendor} size={25} />
            <div>
              <h2>{history.row.player ?? history.row.team ?? 'Game market'}</h2>
              <p>
                {title(history.row.type)} ·{' '}
                {periods[history.row.period] ?? history.row.period} ·{' '}
                {bookName(history.row.vendor)} · Latest 240 observations
              </p>
            </div>
            <button
              type="button"
              onClick={() => setHistory(null)}
              aria-label="Close price history"
            >
              <X size={18} />
            </button>
          </div>
          {history.loading ? (
            <p role="status">Loading price history…</p>
          ) : history.error ? (
            <p role="alert">{history.error}</p>
          ) : (
            <>
              <ResearchLineChart
                label="Observed implied probability"
                formatValue={(value) => value.toFixed(1) + '%'}
                points={history.values.map((observation) => ({
                  label: time(observation.at),
                  value: observation.removed
                    ? null
                    : (observation.prices.find((price) => price.side === 'yes')
                          ?.prob ?? null) == null
                      ? null
                      : observation.prices.find(
                          (price) => price.side === 'yes',
                        )!.prob * 100,
                }))}
              />
              <div className={styles.historyTape}>
                {history.values
                  .slice()
                  .reverse()
                  .map((observation, index) => (
                    <div key={observation.at + ':' + index}>
                      <time>{time(observation.at)}</time>
                      <span>
                        {observation.removed
                          ? 'Withdrawn'
                          : observation.prices
                              .map(
                                (price) =>
                                  (history.row.outcomes.find(
                                    (side) => side.side === price.side,
                                  )?.name ?? price.side) +
                                  ' ' +
                                  odds(price.american),
                              )
                              .join(' · ')}
                      </span>
                    </div>
                  ))}
              </div>
              {!history.values.length && (
                <p>No saved observations for this contract yet.</p>
              )}
            </>
          )}
        </section>
      )}
      <div className={styles.count}>
        <span>
          {total
            ? `${page * size + 1}–${Math.min((page + 1) * size, total)} of ${total.toLocaleString()} book lines`
            : 'No matching lines'}
          {refreshing && <small>Updating…</small>}
        </span>
        <span>American odds</span>
      </div>
      {data?.available === false ? (
        <div className={styles.empty} role="status">
          {data.reason ?? 'Prices are not available for this view yet.'}
        </div>
      ) : loading ? (
        <div className={styles.empty} role="status">
          Loading markets…
        </div>
      ) : (
        <div className={styles.rows}>
          {data?.rows?.map((row) => (
            <article key={row.id} className={styles.row}>
              <div className={styles.contract}>
                <strong>
                  {row.player ??
                    row.team ??
                    (row.type === 'moneyline'
                      ? selected?.away.id + ' / ' + selected?.home.id
                      : 'Game market')}
                </strong>
                <span>
                  {title(row.type)}
                  {row.line == null ? '' : ` · ${row.line}`}
                  <small>
                    {periods[row.period] ?? row.period}
                    {row.team ? ' · ' + row.team : ''}
                  </small>
                </span>
              </div>
              <div className={styles.book}>
                <BookLogo vendor={row.vendor} size={27} />
                <span>{bookName(row.vendor)}</span>
              </div>
              <div className={styles.prices}>
                {row.outcomes.map((outcome) => {
                  const price = row.prices.find(
                    (price) => price.side === outcome.side,
                  );
                  return (
                    <div key={outcome.side}>
                      <span>{outcome.name}</span>
                      <b>{price ? odds(price.american) : '—'}</b>
                      {price && (price.fee != null || price.size != null) && (
                        <small>
                          {price.fee != null
                            ? `Fee ${(price.fee * 100).toFixed(2)}%`
                            : ''}
                          {price.size != null
                            ? ` · ${price.size.toLocaleString()} available`
                            : ''}
                        </small>
                      )}
                    </div>
                  );
                })}
              </div>
              <button
                type="button"
                className={styles.historyButton}
                onClick={() => void showHistory(row)}
                aria-label={`Price history for ${row.player ?? row.team ?? 'game'} ${title(row.type)} at ${bookName(row.vendor)}`}
              >
                <History size={17} />
                <span>History</span>
              </button>
              <details className={styles.quoteDetails}>
                <summary>Quote times</summary>
                <dl>
                  <dt>Observed</dt>
                  <dd>{time(row.observedAt)}</dd>
                  <dt>Last recorded change</dt>
                  <dd>{time(row.changedAt)}</dd>
                  {row.prices.map((price) => (
                    <div key={price.side}>
                      <dt>
                        {
                          row.outcomes.find((side) => side.side === price.side)
                            ?.name
                        }{' '}
                        · source first seen
                      </dt>
                      <dd>{time(new Date(price.since).toISOString())}</dd>
                      {price.book_ts != null && (
                        <>
                          <dt>Book timestamp</dt>
                          <dd>{time(new Date(price.book_ts).toISOString())}</dd>
                        </>
                      )}
                    </div>
                  ))}
                </dl>
              </details>
            </article>
          ))}
        </div>
      )}
      <nav className={styles.pagination} aria-label="Market pages">
        <button
          type="button"
          disabled={page === 0 || refreshing}
          onClick={() => setPage((value) => value - 1)}
        >
          <ArrowLeft size={16} />
          Previous
        </button>
        <span>Page {page + 1}</span>
        <button
          type="button"
          disabled={(page + 1) * size >= total || refreshing}
          onClick={() => setPage((value) => value + 1)}
        >
          Next
          <ArrowRight size={16} />
        </button>
      </nav>
    </div>
  );
}
