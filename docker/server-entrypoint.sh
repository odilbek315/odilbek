#!/bin/sh
set -e
cd /app/apps/server
echo "Applying database migrations..."
prisma migrate deploy --schema prisma/schema.prisma
echo "Starting server..."
exec node dist/index.js
