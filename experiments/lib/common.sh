#!/usr/bin/env bash
# Hàm dùng chung cho experiments/run-e*.sh. Chạy từ thư mục backend/ (Git Bash hoặc Linux).
set -euo pipefail
export MSYS_NO_PATHCONV=1   # Git Bash: không đổi /experiments thành đường dẫn Windows

RAW=experiments/results/raw
mkdir -p "$RAW"

# k6 trong Docker, cùng mạng nextech. $1 = script, $2 = file summary, còn lại = -e KEY=VALUE thêm
k6() {
  local script=$1 out=$2; shift 2
  docker run --rm -i --network nextech -e BASE_URL=http://api-gateway:8080 "$@" \
    -v "$PWD/experiments:/experiments" grafana/k6 run \
    --summary-export="/experiments/results/raw/$out" "/experiments/k6/$script"
}

toxic_on() {   # $1 = proxy (catalog | promotion), $2 = độ trễ ms
  curl -sS -X POST "http://localhost:8474/proxies/$1/toxics" -H 'Content-Type: application/json' \
    -d "{\"name\":\"slow\",\"type\":\"latency\",\"stream\":\"downstream\",\"attributes\":{\"latency\":$2}}" >/dev/null
  echo "[$(date +%T)] $1 chậm $2 ms"
}

toxic_off() {
  curl -sS -X DELETE "http://localhost:8474/proxies/$1/toxics/slow" >/dev/null || true
  echo "[$(date +%T)] bỏ độ trễ $1"
}

check_args() {   # $1 = mode (before | after), $2 = lần (1..3)
  if [[ ${1:-} != before && ${1:-} != after ]] || [[ -z ${2:-} ]]; then
    echo "Dùng: $0 <before|after> <lần>   (dựng hệ thống đúng chế độ trước, xem NT_Failure_Experiment_Guide §1)" >&2
    exit 1
  fi
}
