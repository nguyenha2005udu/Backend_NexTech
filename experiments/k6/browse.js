// Chạy song song với checkout.js trong E1, E2: chứng minh phần không phụ thuộc service đang lỗi vẫn chạy.
// GET /api/products đi thẳng gateway → catalog (không qua Toxiproxy); GET /api/orders chỉ đọc order_db.
//   MSYS_NO_PATHCONV=1 docker run --rm -i --network nextech -e BASE_URL=http://api-gateway:8080 \
//     -v "$PWD/experiments:/experiments" grafana/k6 run \
//     --summary-export=/experiments/results/raw/e1-after-1-browse.json /experiments/k6/browse.js
import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE = __ENV.BASE_URL || 'http://api-gateway:8080';
// Dùng load50 để không giành giỏ với các VU của checkout.js
const EMAIL = __ENV.EMAIL || 'load50@nextech.local';

export const options = {
  scenarios: {
    browse: { executor: 'constant-vus', vus: Number(__ENV.VUS || 2), duration: __ENV.DURATION || '60s' },
  },
  // Tách số liệu theo route trong bảng tổng kết
  thresholds: {
    'http_req_duration{name:GET /api/products}': ['p(95)>=0'],
    'http_req_duration{name:GET /api/orders}': ['p(95)>=0'],
    'checks{name:GET /api/products}': ['rate>=0'],
    'checks{name:GET /api/orders}': ['rate>=0'],
  },
  summaryTrendStats: ['avg', 'med', 'p(95)', 'max', 'count'],
};

export function setup() {
  const res = http.post(
    `${BASE}/api/auth/login`,
    JSON.stringify({ email: EMAIL, password: 'Load@123' }),
    { headers: { 'Content-Type': 'application/json' } },
  );
  if (res.status !== 200) throw new Error(`Đăng nhập lỗi ${res.status}`);
  return Object.entries(res.cookies).map(([k, v]) => `${k}=${v[0].value}`).join('; ');
}

export default function (cookies) {
  const products = http.get(`${BASE}/api/products?page=1&limit=10`, {
    tags: { name: 'GET /api/products' },
    timeout: '65s',
  });
  check(products, { '200': (r) => r.status === 200 }, { name: 'GET /api/products' });

  const orders = http.get(`${BASE}/api/orders`, {
    headers: { Cookie: cookies },
    tags: { name: 'GET /api/orders' },
    timeout: '65s',
  });
  check(orders, { '200': (r) => r.status === 200 }, { name: 'GET /api/orders' });
  sleep(1);
}
