// Tải đặt hàng cho thí nghiệm E1, E2a, E3 (project-knowledge/guides/NT_Failure_Experiment_Guide.md §3).
// Chạy trong Docker, cùng mạng nextech:
//   MSYS_NO_PATHCONV=1 docker run --rm -i --network nextech -e BASE_URL=http://api-gateway:8080 \
//     -v "$PWD/experiments:/experiments" grafana/k6 run \
//     --summary-export=/experiments/results/raw/e1-after-1.json /experiments/k6/checkout.js
// Biến môi trường:
//   VUS (10), DURATION (60s): số VU và thời gian của nhóm chính
//   DISCOUNT_CODE: mã giảm giá cho nhóm chính (E3 dùng SALE10); bỏ trống là không dùng mã
//   NO_CODE_VUS (0): thêm một nhóm VU đặt hàng không mã, chạy song song (E3)
// Mỗi VU dùng một tài khoản loadNN riêng (SEED_LOAD=true) để các VU không giành nhau một giỏ.
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Trend } from 'k6/metrics';

const BASE = __ENV.BASE_URL || 'http://api-gateway:8080';
const VUS = Number(__ENV.VUS || 10);
const DURATION = __ENV.DURATION || '60s';
const DISCOUNT_CODE = __ENV.DISCOUNT_CODE || '';
const NO_CODE_VUS = Number(__ENV.NO_CODE_VUS || 0);

// Seed catalog: SP-NHIEU và SP-DAT, tồn 100.000 (guides/NT_Docker_Local_Guide.md §5)
const PRODUCT = 'bbbbbbbb-0000-4000-8000-000000000101';
const SPARE_PRODUCT = 'bbbbbbbb-0000-4000-8000-000000000102';
const PASSWORD = 'Load@123';

// Tách số đếm theo status và mã lỗi để điền bảng kết quả
const statusCount = new Counter('checkout_status');
const checkoutTime = new Trend('checkout_duration', true);

const scenarios = {
  with_code: {
    executor: 'constant-vus',
    vus: VUS,
    duration: DURATION,
    exec: 'checkoutMain',
  },
};
if (NO_CODE_VUS > 0) {
  scenarios.no_code = {
    executor: 'constant-vus',
    vus: NO_CODE_VUS,
    duration: DURATION,
    exec: 'checkoutNoCode',
  };
}

// k6 chỉ tách số đếm theo tag khi có threshold cho tag đó. Threshold 'count>=0' luôn đạt, chỉ để bảng tổng kết
// in ra checkout_status{status:503}, checkout_status{code:NT-GEN-0503}... (0 là không có phản hồi)
const STATUSES = ['0', '201', '202', '400', '404', '409', '429', '500', '502', '503', '504'];
const CODES = ['NT-GEN-0503', 'NT-GEN-0504', 'NT-GEN-0500', 'NT-GW-0503', 'NT-GW-0504', 'NT-ORD-1001', 'NT-ORD-1009', 'NT-CAT-1001'];
const thresholds = {};
for (const st of STATUSES) thresholds[`checkout_status{status:${st}}`] = ['count>=0'];
for (const c of CODES) thresholds[`checkout_status{code:${c}}`] = ['count>=0'];
for (const g of ['co_ma', 'khong_ma']) thresholds[`checkout_duration{group:${g}}`] = ['p(95)>=0'];

export const options = {
  scenarios,
  thresholds,
  // Chế độ "trước": request có thể treo lâu; mỗi request chờ tối đa 65 giây
  setupTimeout: '120s',
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max', 'count'],
};

/** Tài khoản và địa chỉ cố định của seed tải (services/identity/src/database/seed.ts loadAccounts) */
function account(n) {
  const nn = String(n).padStart(2, '0');
  return {
    email: `load${nn}@nextech.local`,
    addressId: `aaaaaaaa-0000-4000-9000-${String(100 + n).padStart(12, '0')}`,
  };
}

function login(email) {
  const res = http.post(
    `${BASE}/api/auth/login`,
    JSON.stringify({ email, password: PASSWORD }),
    { headers: { 'Content-Type': 'application/json' } },
  );
  if (res.status !== 200) throw new Error(`Đăng nhập ${email} lỗi ${res.status}: ${res.body}`);
  return Object.entries(res.cookies)
    .map(([k, v]) => `${k}=${v[0].value}`)
    .join('; ');
}

export function setup() {
  const total = VUS + NO_CODE_VUS;
  if (total > 50) throw new Error('Seed tải chỉ có 50 tài khoản (VUS + NO_CODE_VUS ≤ 50)');
  const sessions = [];
  for (let i = 1; i <= total; i++) {
    const a = account(i);
    const cookies = login(a.email);
    // Dòng dự phòng: catalog chết thì không thêm giỏ được, vẫn còn dòng này để đặt.
    // Không có thì giỏ trống, mọi đơn trả 400 NT-ORD-1001, che mất lỗi thật cần đo.
    http.post(
      `${BASE}/api/cart/items`,
      JSON.stringify({ product_id: SPARE_PRODUCT, quantity: 1 }),
      { headers: { 'Content-Type': 'application/json', Cookie: cookies } },
    );
    sessions.push({ cookies, addressId: a.addressId });
  }
  return sessions;
}

function placeOrder(s, discountCode, group) {
  const params = {
    headers: { 'Content-Type': 'application/json', Cookie: s.cookies },
    timeout: '65s',
  };

  http.post(
    `${BASE}/api/cart/items`,
    JSON.stringify({ product_id: PRODUCT, quantity: 1 }),
    params,
  );

  // Ưu tiên dòng vừa thêm; không có thì dùng dòng dự phòng
  const cart = http.get(`${BASE}/api/cart`, params);
  const items = cart.status === 200 ? cart.json('items') || [] : [];
  const line = items.find((i) => i.product.id === PRODUCT) || items[0];
  const body = { address_id: s.addressId };
  if (line) body.cart_item_ids = [line.id];
  if (discountCode) body.discount_code = discountCode;

  const res = http.post(`${BASE}/api/orders`, JSON.stringify(body), {
    ...params,
    tags: { name: 'POST /api/orders', group },
  });

  let code = '';
  if (res.status >= 400) {
    try {
      code = res.json('code') || '';
    } catch (_) {
      code = 'khong-phai-json';
    }
  }
  statusCount.add(1, { status: String(res.status), code, group });
  checkoutTime.add(res.timings.duration, { group });
  check(res, { 'có phản hồi': (r) => r.status !== 0 });
  sleep(0.5);
}

export function checkoutMain(sessions) {
  // __VU đánh số chung cho mọi scenario (1..VUS+NO_CODE_VUS), mỗi VU chỉ thuộc một scenario → mỗi VU một tài khoản
  const s = sessions[(__VU - 1) % sessions.length];
  placeOrder(s, DISCOUNT_CODE, DISCOUNT_CODE ? 'co_ma' : 'khong_ma');
}

export function checkoutNoCode(sessions) {
  const s = sessions[(__VU - 1) % sessions.length];
  placeOrder(s, '', 'khong_ma');
}
