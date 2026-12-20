#!/usr/bin/env bash
# E2 — Làm chậm service (NT_Failure_Experiment_Guide §5).
#   a: catalog chậm 5 giây khi đang có tải đặt hàng
#   b: promotion chậm 5 giây, đặt 1 đơn có mã, theo dõi 202 → kết quả cuối (đối soát)
# Dùng: bash experiments/run-e2.sh <a|b> <before|after> <lần>
source "$(dirname "$0")/lib/common.sh"
PART=${1:-}; shift || true
check_args "$@"
MODE=$1 RUN=$2 TAG="e2$PART-$1-$2"

if [[ $PART == a ]]; then
  bash experiments/lib/snapshot.sh > "$RAW/$TAG-snapshot-before.txt"
  k6 checkout.js "$TAG.json" > "$RAW/$TAG-k6.txt" 2>&1 &
  K6=$!
  k6 browse.js "$TAG-browse.json" > "$RAW/$TAG-browse.txt" 2>&1 &
  BROWSE=$!
  sleep 15; toxic_on catalog 5000
  sleep 25; toxic_off catalog
  wait $K6 $BROWSE || true
  sleep 30
  bash experiments/lib/snapshot.sh > "$RAW/$TAG-snapshot-after.txt"
elif [[ $PART == b ]]; then
  JAR=$(mktemp)
  BASE=http://localhost:8080
  curl -sS -c "$JAR" -H 'Content-Type: application/json' \
    -d '{"email":"load49@nextech.local","password":"Load@123"}' "$BASE/api/auth/login" >/dev/null
  curl -sS -b "$JAR" -H 'Content-Type: application/json' \
    -d '{"product_id":"bbbbbbbb-0000-4000-8000-000000000101","quantity":1}' "$BASE/api/cart/items" >/dev/null
  bash experiments/lib/snapshot.sh > "$RAW/$TAG-snapshot-before.txt"
  toxic_on promotion 5000
  echo "[$(date +%T)] đặt hàng có mã SALE10"
  curl -sS -b "$JAR" -o "$RAW/$TAG-order.json" \
    -w 'status=%{http_code} thoi_gian_s=%{time_total}\n' -H 'Content-Type: application/json' \
    -d '{"address_id":"aaaaaaaa-0000-4000-9000-000000000149","discount_code":"SALE10"}' \
    "$BASE/api/orders" | tee "$RAW/$TAG-result.txt"
  cat "$RAW/$TAG-order.json"; echo
  ORDER=$(node -e "try{console.log(JSON.parse(require('fs').readFileSync(process.argv[1],'utf8')).id||'')}catch{console.log('')}" "$RAW/$TAG-order.json")
  toxic_off promotion
  if [[ -n $ORDER ]]; then
    START=$(date +%s)
    for _ in $(seq 1 36); do   # hỏi lại mỗi 5 giây, tối đa 3 phút
      ST=$(curl -sS -b "$JAR" "$BASE/api/orders/$ORDER" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{try{console.log(JSON.parse(s).status)}catch{console.log('?')}})")
      echo "[$(date +%T)] +$(( $(date +%s) - START ))s don=$ORDER status=$ST" | tee -a "$RAW/$TAG-result.txt"
      [[ $ST != processing ]] && break
      sleep 5
    done
  fi
  bash experiments/lib/snapshot.sh > "$RAW/$TAG-snapshot-after.txt"
  rm -f "$JAR"
else
  echo "Dùng: $0 <a|b> <before|after> <lần>" >&2; exit 1
fi
echo "Kết quả ở $RAW/$TAG-*. Điền vào experiments/results/SUMMARY.md"
