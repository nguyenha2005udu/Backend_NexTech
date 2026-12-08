// PUT /api/orders/:id/confirm-received — người mua xác nhận đã nhận hàng, shipped → completed.
// Mới, be/ không có (sổ B47, NT.ORDER v1.11 API_Spec §1 route 13, Processing_Flow §4.1).
// Mẫu khoá như OrderCancelService.cancelByUser: khoá đơn có thời hạn (BR-20) bọc transaction khoá dòng,
// nên người mua và admin cùng xác nhận thì người sau thấy completed → 400 NT-ORD-1007.
import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Order } from '../../database/entities/order.entity';
import { invalidTransition, lockBusyTo409, orderNotFound } from '../../errors';
import { OrderLockService } from '../../redis/order-lock.service';

export interface ConfirmReceivedResponse {
  id: string;
  status: 'completed';
  updated_at: Date;
}

@Injectable()
export class OrderReceiveService {
  constructor(
    private readonly ds: DataSource,
    private readonly lock: OrderLockService,
  ) {}

  confirmReceived(
    userId: string,
    id: string,
  ): Promise<ConfirmReceivedResponse> {
    return this.lock
      .withOrderLock(id, () => this.confirmReceivedTx(userId, id))
      .catch(lockBusyTo409);
  }

  // 2 truy vấn: SELECT … FOR UPDATE, UPDATE … RETURNING (đo thật ở int-spec). Không dùng save: save đọc lại đơn,
  // thêm 1 truy vấn. Không đọc payments, không outbox, không gỡ hẹn (đơn shipped không có hẹn).
  private confirmReceivedTx(userId: string, id: string) {
    return this.ds.transaction(async (m) => {
      const order = await m.findOne(Order, {
        where: { id, user_id: userId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!order) throw orderNotFound();
      if (order.status !== 'shipped') {
        throw invalidTransition(order.status, 'completed');
      }

      // Dòng đã khoá FOR UPDATE nên không cần thêm điều kiện status vào WHERE
      const updated = await m
        .createQueryBuilder()
        .update(Order)
        .set({ status: 'completed' })
        .where('id = :id', { id })
        .returning(['updated_at'])
        .execute();
      const [row] = updated.raw as Array<{ updated_at: Date }>;
      return {
        id,
        status: 'completed' as const,
        updated_at: row.updated_at,
      };
    });
  }
}
