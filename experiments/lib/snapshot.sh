#!/usr/bin/env bash
# In các số dùng để kiểm tra bất biến (NT_Failure_Experiment_Guide §3). Chạy từ thư mục backend/:
#   bash experiments/lib/snapshot.sh > experiments/results/raw/e1-after-1-before.txt
# Bất biến kho: tổng tồn ban đầu = tổng tồn hiện tại + số lượng trong đơn còn hiệu lực.
set -euo pipefail
q() { docker compose exec -T postgres psql -U postgres -d "$1" -At -F ' ' -c "$2" | tr '\n' ';'; }

echo "thoi_diem=$(date -Iseconds)"
echo "tong_ton_kho=$(q catalog_db "select coalesce(sum(stock_quantity),0) from products")"
echo "ton_kho_nho_nhat=$(q catalog_db "select coalesce(min(stock_quantity),0) from products")"
echo "phieu_giu=$(q catalog_db "select status, count(*) from stock_reservations group by 1 order by 1")"
echo "don=$(q order_db "select status, count(*) from orders group by 1 order by 1")"
# Đơn còn giữ hàng: pending, paid, shipped, completed (completed thêm ở B47). processing chưa có kết quả cuối
echo "so_luong_trong_don_hieu_luc=$(q order_db "select coalesce(sum(i.quantity),0) from order_items i join orders o on o.id=i.order_id where o.status in ('pending','paid','shipped','completed')")"
echo "don_processing=$(q order_db "select count(*) from orders where status='processing'")"
echo "task_ton=$(q order_db "select count(*) from saga_tasks where status='pending'")"
echo "outbox_order_ton=$(q order_db "select count(*) from outbox where published_at is null")"
echo "luot_dung_ma=$(q promotion_db "select status, count(*) from redemptions group by 1 order by 1")"
echo "used_count_SALE10=$(q promotion_db "select used_count from discount_codes where code='SALE10'")"
echo "thong_bao=$(q notification_db "select count(*) from notifications")"
