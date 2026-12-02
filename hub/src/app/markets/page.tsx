import { redirect } from 'next/navigation';

// Old links return to the existing research workspace; no separate odds product.
export default async function MarketsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const key of ['date', 'book'])
    if (typeof params[key] === 'string') query.set(key, params[key]);
  redirect(
    (params.league === 'nfl' ? '/the-sideline' : '/the-paint') +
      (query.size ? '?' + query : ''),
  );
}
