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
trap 'kill $MOCK $APP 2>/dev/null; pkill -f mock-supabase; pkill -f next-server || true' EXIT
sleep 4
node e2e/payments.js "$OUT"

# Иврит — на чистых данных
kill $MOCK; node e2e/mock-supabase.js >> "$OUT/mock.log" 2>&1 & MOCK=$!
sleep 1
node e2e/hebrew.js "$OUT"

# Видео — на чистых данных (в сценарии оплаты помощника в конце банят)
if command -v ffmpeg >/dev/null; then
  kill $MOCK; node e2e/mock-supabase.js >> "$OUT/mock.log" 2>&1 & MOCK=$!
  sleep 1
  ffmpeg -loglevel error -y -f lavfi -i testsrc=size=320x240:rate=15 -t 5 -c:v libvpx -b:v 200k "$OUT/short.webm"
  ffmpeg -loglevel error -y -f lavfi -i testsrc=size=160x120:rate=5 -t 61 -c:v libvpx -b:v 50k "$OUT/long.webm"
  node e2e/video.js "$OUT" "$OUT/short.webm" "$OUT/long.webm"
else
  echo "Нет ffmpeg — сценарий видео пропущен"
fi
echo "Скриншоты: $OUT"
