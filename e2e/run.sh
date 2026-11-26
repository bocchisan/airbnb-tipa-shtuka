#!/usr/bin/env bash
# Сценарий оплаты в браузере на поддельном Supabase (без сети и без регистраций).
# Правила базы проверяются отдельно: supabase/tests/run.sh
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=$(mktemp -d)
export NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321 NEXT_PUBLIC_SUPABASE_ANON_KEY=dummy
npm run build >/dev/null
node e2e/mock-supabase.js > "$OUT/mock.log" 2>&1 & MOCK=$!
PAYMENTS_PROVIDER=test MODERATION_PROVIDER=test SUPABASE_SERVICE_ROLE_KEY=service-key npx next start -p 3000 > "$OUT/next.log" 2>&1 & APP=$!
trap 'kill $MOCK $APP 2>/dev/null; pkill -f next-server || true' EXIT
sleep 4
node e2e/payments.js "$OUT"
echo "Скриншоты: $OUT"
