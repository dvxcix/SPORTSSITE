import { build } from 'esbuild';
await build({
  entryPoints: ['workers/bestbook/main.ts'],
  outfile: 'dist/bestbook-worker.cjs',
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node24',
  external: ['@supabase/supabase-js', 'ws'],
  plugins: [
    {
      name: 'server-runtime',
      setup(builder) {
        builder.onResolve({ filter: /^server-only$/ }, () => ({
          path: 'server-only',
          namespace: 'guard',
        }));
        builder.onLoad({ filter: /.*/, namespace: 'guard' }, () => ({
          contents: '',
          loader: 'js',
        }));
      },
    },
  ],
});
