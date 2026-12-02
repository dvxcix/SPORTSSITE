FROM node:24-slim AS build
WORKDIR /app
COPY workers/bestbook/package.json workers/bestbook/package-lock.json ./
RUN npm ci --ignore-scripts
COPY workers/bestbook/main.ts workers/bestbook/build.mjs ./workers/bestbook/
COPY src/lib/bestbookStream.ts src/lib/bestbookClient.ts src/lib/bestbook.ts src/lib/sportsbooks.ts ./src/lib/
COPY src/lib/supabase/admin.ts ./src/lib/supabase/
RUN node workers/bestbook/build.mjs && npm prune --omit=dev --ignore-scripts

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && apt-get clean
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist/bestbook-worker.cjs ./worker.cjs
USER node
CMD ["node", "--max-old-space-size=1536", "worker.cjs"]
