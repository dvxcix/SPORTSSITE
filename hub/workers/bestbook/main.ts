import { createServer } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { collectBestBookStream } from '../../src/lib/bestbookStream';

// This process runs only in the cloud. It shares the existing database lease
// with the cron fallback, so there is never a second source writer.
const shutdown = new AbortController();
let lastProgress = Date.now();
process.on('SIGTERM', () => shutdown.abort());
process.on('SIGINT', () => shutdown.abort());

const server = createServer((request, response) => {
  response.statusCode =
    request.url === '/health' &&
    !shutdown.signal.aborted &&
    Date.now() - lastProgress < 120000
      ? 200
      : 503;
  response.end();
}).listen(1234, '0.0.0.0');

async function main() {
  let failures = 0;
  console.info('[bestbook-worker]', { stage: 'started' });
  while (!shutdown.signal.aborted) {
    lastProgress = Date.now();
    let wait = 2000;
    try {
      const report = await collectBestBookStream(undefined, {
        continuous: true,
        signal: shutdown.signal,
        onProgress: () => {
          lastProgress = Date.now();
        },
      });
      failures = 0;
      if ('reason' in report && report.reason === 'operator-paused')
        wait = 30000;
      else if (!report.skipped && 'frames' in report)
        console.info('[bestbook-worker]', {
          stage: 'released',
          frames: report.frames,
        });
    } catch {
      failures++;
      wait = Math.min(60000, 5000 * 2 ** Math.min(failures - 1, 4));
      console.warn('[bestbook-worker]', {
        stage: 'reconnecting',
        retryMs: wait,
      });
    }
    if (!shutdown.signal.aborted)
      await delay(wait, undefined, { signal: shutdown.signal }).catch(
        () => null,
      );
  }
  await new Promise<void>((resolve) => server.close(() => resolve()));
}

void main().catch(() => {
  console.error('[bestbook-worker]', { stage: 'stopped' });
  server.close();
  process.exitCode = 1;
});
