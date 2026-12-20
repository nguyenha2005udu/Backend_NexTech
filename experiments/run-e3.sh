#!/usr/bin/env bash
# E3 — Tắt promotion giữa saga (NT_Failure_Experiment_Guide §6).
# 10 VU đặt hàng có mã SALE10, 5 VU không mã chạy song song: đơn không mã vẫn phải 201.
# Số thuyết phục nhất: lượng kho thất thoát (phương trình kho trong snapshot) trước và sau khi có hoàn tác.
# Dùng: bash experiments/run-e3.sh <before|after> <lần>
source "$(dirname "$0")/lib/common.sh"
check_args "$@"
MODE=$1 RUN=$2 TAG="e3-$1-$2"

bash experiments/lib/snapshot.sh > "$RAW/$TAG-snapshot-before.txt"
k6 checkout.js "$TAG.json" -e DISCOUNT_CODE=SALE10 -e NO_CODE_VUS=5 > "$RAW/$TAG-k6.txt" 2>&1 &
K6=$!
sleep 15
echo "[$(date +%T)] dừng promotion-service"; docker compose stop promotion-service
sleep 25
echo "[$(date +%T)] bật promotion-service"; docker compose start promotion-service
wait $K6 || true
echo "Đợi 30 giây cho đối soát"; sleep 30
bash experiments/lib/snapshot.sh > "$RAW/$TAG-snapshot-after.txt"
echo "Sau 3 phút chạy lại snapshot để đếm đơn processing kẹt. Kết quả ở $RAW/$TAG-*"
