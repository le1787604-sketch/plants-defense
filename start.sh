#!/bin/sh

echo "==> NODE_ENV: $NODE_ENV"
echo "==> PORT: $PORT"
echo "==> DATABASE_URL set: $([ -n "$DATABASE_URL" ] && echo yes || echo NO)"

# Chạy migration PostgreSQL
echo "==> Running database migrations..."
npm run db:push 2>&1 || echo "WARN: Migration failed, server will still start..."

echo "==> Starting server..."
node dist/index.cjs