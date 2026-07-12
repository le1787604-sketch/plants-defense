#!/bin/sh

echo "Running migrations..."

npm run db:push -- --force

echo "Starting server..."

node dist/index.cjs