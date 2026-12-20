# Kết quả thí nghiệm lỗi

> Cách chạy: `project-knowledge/guides/NT_Failure_Experiment_Guide.md`. Script: `experiments/run-e1.sh`, `run-e2.sh`, `run-e3.sh`.
> Số liệu thô (k6 summary, snapshot DB) nằm ở `experiments/results/raw/` (không đưa lên Git).
>
> **Mọi ô chỉ điền số đo thật.** Ô chưa đo để trống. Kết quả khác kỳ vọng thì ghi đúng số đo và giải thích ở cột Ghi chú.

## Môi trường đo

| Mục | Giá trị |
|---|---|
| Máy (CPU, RAM) | |
| Docker Desktop, giới hạn bộ nhớ | |
| Commit | |
| Ngày đo | |
| Tải | k6 `constant-vus`, 10 VU, 60 giây (E3: thêm 5 VU không mã) |

Hai chế độ:

| Chế độ | Cấu hình |
|---|---|
| Trước khi xử lý | `RESILIENCE_ENABLED=false PROXY_TIMEOUT_MS=60000 RATE_LIMIT_PER_MIN=0` |
| Sau khi xử lý | `RATE_LIMIT_PER_MIN=0`, còn lại mặc định |

## E1 — Tắt catalog khi đang đặt hàng

Catalog dừng ở giây 15, bật lại ở giây 40.

| Chỉ số | Trước (lần 1 / 2 / 3) | Sau (lần 1 / 2 / 3) | Ghi chú |
|---|---|---|---|
| Status khi catalog chết (số đơn theo status, mã lỗi) | | | |
| p95 `POST /api/orders` (ms) | | | |
| Số lời gọi tới catalog khi mạch mở | | | |
| `GET /api/orders` khi catalog chết (tỉ lệ 200) | | | |
| Thời gian hồi phục sau khi bật lại (giây) | | | |
| Phương trình kho có cân | | | |
| Đơn `processing` kẹt sau 3 phút | | | |

## E2a — Catalog chậm 5 giây

| Chỉ số | Trước | Sau | Ghi chú |
|---|---|---|---|
| p95 `POST /api/orders` lúc chậm (ms) | | | |
| Status lúc chậm | | | |
| Thông lượng (request/giây) | | | |
| p95 `GET /api/products` qua gateway (ms) | | | |
| Đơn `processing` kẹt sau 3 phút | | | |

## E2b — Promotion chậm 5 giây, một đơn có mã

| Chỉ số | Trước | Sau | Ghi chú |
|---|---|---|---|
| Status | | | |
| Thời gian phản hồi (giây) | | | |
| Trạng thái đơn ngay sau khi trả lời | | | |
| Thời gian tới khi đơn có kết quả cuối (giây) | | | |
| `used_count` của SALE10 tăng đúng 1 | | | |
| Kho bị trừ đúng 1 lần | | | |

## E3 — Tắt promotion giữa saga

| Chỉ số | Trước | Sau | Ghi chú |
|---|---|---|---|
| Status đơn có mã | | | |
| Status đơn không có mã | | | |
| Phiếu giữ kho `reserved` của đơn thất bại | | | |
| Lượng kho thất thoát (phương trình kho) | | | |
| Đơn `processing` kẹt | | | |

## Kết luận

(Viết sau khi có số đo.)
