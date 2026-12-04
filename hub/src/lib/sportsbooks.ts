/** Shared public identity catalog. Provider IDs never double as member preference IDs. */
export const SPORTSBOOKS = [
  {
    key: 'fanduel',
    label: 'FanDuel',
    bestbook: 'fd',
    logo: '/sportsbooks/fanduel.ico',
    kind: 'sportsbook',
  },
  {
    key: 'draftkings',
    label: 'DraftKings',
    bestbook: 'dk',
    logo: '/sportsbooks/draftkings.png',
    kind: 'sportsbook',
  },
  {
    key: 'betmgm',
    label: 'BetMGM',
    bestbook: 'mgm',
    logo: '/sportsbooks/betmgm.png',
    kind: 'sportsbook',
  },
  {
    key: 'caesars',
    label: 'Caesars',
    bestbook: null,
    logo: '/sportsbooks/caesars.png',
    kind: 'sportsbook',
  },
  {
    key: 'fanatics',
    label: 'Fanatics',
    bestbook: 'fan',
    logo: '/sportsbooks/fanatics.svg',
    kind: 'sportsbook',
  },
  {
    key: 'betrivers',
    label: 'BetRivers',
    bestbook: 'brs',
    logo: '/sportsbooks/betrivers.ico',
    kind: 'sportsbook',
  },
  {
    key: 'pinnacle',
    label: 'Pinnacle',
    bestbook: 'pin',
    logo: '/sportsbooks/pinnacle.ico',
    kind: 'sportsbook',
  },
  {
    key: 'circa',
    label: 'Circa Sports',
    bestbook: 'circa',
    logo: '/sportsbooks/circa.png',
    kind: 'sportsbook',
  },
  {
    key: 'hardrock',
    label: 'Hard Rock',
    bestbook: 'hr',
    logo: '/sportsbooks/hardrock.webp',
    kind: 'sportsbook',
  },
  {
    key: 'ballybet',
    label: 'Bally Bet',
    bestbook: 'bally',
    logo: '/sportsbooks/ballybet.webp',
    kind: 'sportsbook',
  },
  {
    key: 'betparx',
    label: 'betPARX',
    bestbook: 'parx',
    logo: '/sportsbooks/betparx.png',
    kind: 'sportsbook',
  },
  {
    key: 'dkpredictions',
    label: 'DK Predictions',
    bestbook: 'dkp',
    logo: '/sportsbooks/dkpredictions.webp',
    kind: 'sportsbook',
  },
  {
    key: 'unibet',
    label: 'Unibet',
    bestbook: 'ub',
    logo: '/sportsbooks/unibet.png',
    kind: 'sportsbook',
  },
  {
    key: 'rebet',
    label: 'Rebet',
    bestbook: 'rebet',
    logo: '/sportsbooks/rebet.webp',
    kind: 'sportsbook',
  },
  {
    key: 'stake',
    label: 'Stake',
    bestbook: 'stake',
    logo: '/sportsbooks/stake.svg',
    kind: 'sportsbook',
  },
  {
    key: 'bet105',
    label: 'Bet105',
    bestbook: 'b105',
    logo: '/sportsbooks/bet105.svg',
    kind: 'sportsbook',
  },
  {
    key: 'bovada',
    label: 'Bovada',
    bestbook: 'bov',
    logo: '/sportsbooks/bovada.webp',
    kind: 'sportsbook',
  },
  {
    key: 'thescore',
    label: 'theScore',
    bestbook: 'tsb',
    logo: '/sportsbooks/thescore.svg',
    kind: 'sportsbook',
  },
  {
    key: 'betway',
    label: 'Betway',
    bestbook: 'bwy',
    logo: '/sportsbooks/betway.webp',
    kind: 'sportsbook',
  },
  {
    key: 'onyx',
    label: 'Onyx',
    bestbook: 'onyx',
    logo: '/sportsbooks/onyx.webp',
    kind: 'sportsbook',
  },
  {
    key: 'betonline',
    label: 'BetOnline',
    bestbook: 'bol',
    logo: '/sportsbooks/betonline.svg',
    kind: 'sportsbook',
  },
  {
    key: 'fliff',
    label: 'Fliff',
    bestbook: 'fliff',
    logo: '/sportsbooks/fliff.webp',
    kind: 'sportsbook',
  },
  {
    key: 'pointsbet',
    label: 'PointsBet',
    bestbook: 'pb',
    logo: '/sportsbooks/pointsbet.webp',
    kind: 'sportsbook',
  },
  {
    key: '888sport',
    label: '888sport',
    bestbook: 's888',
    logo: '/sportsbooks/888sport.webp',
    kind: 'sportsbook',
  },
  {
    key: 'kalshi',
    label: 'Kalshi',
    bestbook: 'kalshi',
    logo: '/sportsbooks/kalshi.webp',
    kind: 'exchange',
  },
  {
    key: 'polymarket',
    label: 'Polymarket',
    bestbook: 'polymarket',
    logo: '/sportsbooks/polymarket.webp',
    kind: 'exchange',
  },
  {
    key: 'novig',
    label: 'Novig',
    bestbook: 'novig',
    logo: '/sportsbooks/novig.webp',
    kind: 'exchange',
  },
  {
    key: 'novigprotected',
    label: 'Novig (protected)',
    bestbook: 'novigp',
    logo: '/sportsbooks/novigprotected.webp',
    kind: 'exchange',
  },
  {
    key: 'prophetx',
    label: 'ProphetX',
    bestbook: 'px',
    logo: '/sportsbooks/prophetx.webp',
    kind: 'exchange',
  },
] as const;

export type SportsbookKey = (typeof SPORTSBOOKS)[number]['key'];
const aliases: Record<string, string> = {
  cz: 'caesars',
  williamhillus: 'caesars',
  williamhill: 'caesars',
  br: 'betrivers',
  ballys: 'ballybet',
  kal: 'kalshi',
  poly: 'polymarket',
  pm: 'polymarket',
  hardrockbet: 'hardrock',
  novigp: 'novigprotected',
  circasports: 'circa',
  ...Object.fromEntries(
    SPORTSBOOKS.filter((book) => book.bestbook).map((book) => [
      book.bestbook,
      book.key,
    ]),
  ),
};
export function canonicalSportsbook(value: string) {
  const key = (value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return Object.hasOwn(aliases, key) ? aliases[key] : key;
}
export function sportsbookName(value: string) {
  const key = canonicalSportsbook(value);
  return (
    SPORTSBOOKS.find((book) => book.key === key)?.label ??
    value.replaceAll('_', ' ')
  );
}
