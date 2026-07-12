#!/bin/sh

# Tạo thư mục data cho SQLite (Railway ephemeral filesystem)
mkdir -p /tmp/data

# Set DB_PATH mặc định nếu chưa có
export DB_PATH="${DB_PATH:-/tmp/data/sqlite.db}"

echo "==> DB_PATH: $DB_PATH"
echo "==> NODE_ENV: $NODE_ENV"
echo "==> PORT: $PORT"

# Chạy migration — dùng || true để server vẫn start nếu migrate fail
echo "==> Running migrations..."
npm run db:push 2>&1 || echo "WARN: Migration failed, continuing anyway..."

echo "==> Starting server..."
node dist/index.cjs