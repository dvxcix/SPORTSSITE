import { NextResponse } from 'next/server';
import { requireCronAuth } from '@/lib/cron-auth';
import { withPipelineHealth } from '@/lib/pipelineHealth';
import { collectBestBookStream } from '@/lib/bestbookStream';

export const runtime = 'nodejs';
export const maxDuration = 300;
export const revalidate = 0;
async function run(request: Request) {
  const denied = requireCronAuth(request);
  if (denied) return denied;
  try {
    return NextResponse.json(await collectBestBookStream(), {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch {
    return NextResponse.json(
      {
        error:
          'Additional odds feed could not refresh. Last observations are preserved.',
      },
      { status: 503 },
    );
  }
}
export const GET = withPipelineHealth('bestbook-stream', run);
