#!/usr/bin/env bash
# E1 — Tắt catalog khi đang đặt hàng (NT_Failure_Experiment_Guide §4).
# Trước khi chạy, dựng hệ thống đúng chế độ (down -v rồi up lại):
#   before: RESILIENCE_ENABLED=false PROXY_TIMEOUT_MS=60000 RATE_LIMIT_PER_MIN=0 \
#           docker compose -f docker-compose.yml -f docker-compose.chaos.yml up -d --build
#   after:  RATE_LIMIT_PER_MIN=0 docker compose -f docker-compose.yml -f docker-compose.chaos.yml up -d --build
# Dùng: bash experiments/run-e1.sh <before|after> <lần>
source "$(dirname "$0")/lib/common.sh"
check_args "$@"
MODE=$1 RUN=$2 TAG="e1-$1-$2"

bash experiments/lib/snapshot.sh > "$RAW/$TAG-snapshot-before.txt"
k6 checkout.js "$TAG.json" > "$RAW/$TAG-k6.txt" 2>&1 &
K6=$!
k6 browse.js "$TAG-browse.json" > "$RAW/$TAG-browse.txt" 2>&1 &
BROWSE=$!

sleep 15
echo "[$(date +%T)] dừng catalog-service"; docker compose stop catalog-service
sleep 25
echo "[$(date +%T)] bật catalog-service"; docker compose start catalog-service
wait $K6 $BROWSE || true

echo "Đợi 30 giây cho đối soát và outbox"; sleep 30
bash experiments/lib/snapshot.sh > "$RAW/$TAG-snapshot-after.txt"
echo "Sau 3 phút chạy: bash experiments/lib/snapshot.sh > $RAW/$TAG-snapshot-3m.txt (đếm đơn processing kẹt)"
echo "Kết quả ở $RAW/$TAG-*. Điền vào experiments/results/SUMMARY.md"
