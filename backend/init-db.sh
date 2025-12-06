#!/bin/sh
echo "🔧 Initializing database..."
npx prisma db push --accept-data-loss --skip-generate
echo "✅ Database schema created"
echo "🌱 Seeding database..."
node prisma/seed.js
echo "✅ Database initialization complete"
