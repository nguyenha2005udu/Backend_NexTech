import { BusinessException } from '@nextech/service-kit';
import { randomUUID } from 'node:crypto';
import { Order } from '../../database/entities/order.entity';
import {
  countQueries,
  createTestDb,
  noHold,
  noLock,
  seedOrder,
  TestDb,
} from '../../test-helpers';
import { AdminOrderService } from '../admin-order/order.admin.service';
import type { OrderCancelService } from '../checkout/order-cancel.service';
import { PaymentCoreService } from '../payment/payment-core.service';
import type { PaymentLedgerService } from '../payment/payment-ledger.service';
import { OrderReceiveService } from './order-receive.service';

// POSTGRES THẬT. Chạy: docker compose up -d postgres && npm run test:int -w services/order -- order-receive
// Sổ B47, NT.ORDER v1.11: số truy vấn Processing_Flow §4.1 (không tính BEGIN/COMMIT), đua người mua/admin.
// Sổ B48, v1.12: đơn COD ghi nhận thu tiền cùng transaction (PaymentCoreService thật; confirmCodByOrder chỉ dùng manager).
// Khoá Redis thay bằng noLock: chỉ còn FOR UPDATE xếp hàng (khoá Redis thật: redis/order-lock.service.int-spec.ts).

jest.setTimeout(60_000);

describe('OrderReceiveService (Postgres thật)', () => {
  let db: TestDb;
  let service: OrderReceiveService;
  let admin: AdminOrderService;
  let paymentCore: PaymentCoreService;

  const statusOf = async (id: string) =>
    (await db.ds.getRepository(Order).findOneByOrFail({ id })).status;
  const errorOf = (p: Promise<unknown>) => p.catch((e: unknown) => e);

  beforeAll(async () => {
    db = await createTestDb();
    paymentCore = new PaymentCoreService(
      db.ds,
      {} as PaymentLedgerService,
      noLock,
      noHold,
    );
    service = new OrderReceiveService(db.ds, noLock, paymentCore);
    // shipped → completed không gọi huỷ
    admin = new AdminOrderService(
      db.ds.getRepository(Order),
      db.ds,
      {} as OrderCancelService,
      paymentCore,
      noLock,
      noHold,
    );
  });

  afterAll(() => db.cleanup());

  beforeEach(async () => {
    await db.ds.query('TRUNCATE orders CASCADE');
  });

  it('đơn shipped của mình → completed; 3 truy vấn (khoá đọc, cập nhật đơn, cập nhật giao dịch COD có điều kiện)', async () => {
    const user = randomUUID();
    const id = await seedOrder(db.ds, { user_id: user, status: 'shipped' });

    const q = countQueries();
    const res = await service.confirmReceived(user, id);
    const n = q.count;
    q.restore();

    expect(Object.keys(res).sort()).toEqual(['id', 'status', 'updated_at']);
    expect(res).toMatchObject({ id, status: 'completed' });
    expect(res.updated_at).toBeInstanceOf(Date);
    expect(await statusOf(id)).toBe('completed');
    expect(n).toBe(3);
  });

  it('đơn của người khác → 404 NT-ORD-1006, đơn không đổi', async () => {
    const id = await seedOrder(db.ds, {
      user_id: randomUUID(),
      status: 'shipped',
    });

    const err = await errorOf(service.confirmReceived(randomUUID(), id));
    expect((err as BusinessException).code).toBe('NT-ORD-1006');
    expect(await statusOf(id)).toBe('shipped');
  });

  it('gọi lần hai → 400 NT-ORD-1007', async () => {
    const user = randomUUID();
    const id = await seedOrder(db.ds, { user_id: user, status: 'shipped' });
    await service.confirmReceived(user, id);

    const err = await errorOf(service.confirmReceived(user, id));
    expect((err as BusinessException).code).toBe('NT-ORD-1007');
  });

  it('người mua và admin xác nhận đồng thời → một 200, một 400 NT-ORD-1007; đơn completed', async () => {
    const user = randomUUID();
    const id = await seedOrder(db.ds, { user_id: user, status: 'shipped' });

    const results = await Promise.allSettled([
      service.confirmReceived(user, id),
      admin.updateStatus(id, { status: 'completed' }),
    ]);

    const ok = results.filter((r) => r.status === 'fulfilled');
    const failed = results.filter(
      (r): r is PromiseRejectedResult => r.status === 'rejected',
    );
    expect(ok).toHaveLength(1);
    expect(failed).toHaveLength(1);
    expect((failed[0].reason as BusinessException).code).toBe('NT-ORD-1007');
    expect(await statusOf(id)).toBe('completed');
  });

  it('admin shipped → completed: 4 truy vấn (khoá đọc, giao dịch COD có điều kiện, save đọc lại, cập nhật; không đọc payments)', async () => {
    const id = await seedOrder(db.ds, {
      user_id: randomUUID(),
      status: 'shipped',
    });

    const q = countQueries();
    await admin.updateStatus(id, { status: 'completed' });
    const n = q.count;
    q.restore();

    expect(await statusOf(id)).toBe('completed');
    expect(n).toBe(4);
  });

  // B48 (NT.ORDER v1.12, Component_Class_Design §7): completed mới ghi nhận thu tiền COD
  const seedPayment = async (
    orderId: string,
    method: 'cod' | 'payos',
    status: 'pending' | 'success',
    paidAt: Date | null = null,
  ) => {
    await db.ds.query(
      `INSERT INTO payments (order_id, method, amount, status, paid_at) VALUES ($1, $2, 230000, $3, $4)`,
      [orderId, method, status, paidAt],
    );
  };
  const paymentOf = async (orderId: string) =>
    (
      await db.ds.query<Array<{ status: string; paid_at: Date | null }>>(
        `SELECT status, paid_at FROM payments WHERE order_id = $1`,
        [orderId],
      )
    )[0];

  it.each<[string, (id: string, user: string) => Promise<unknown>]>([
    [
      'người mua confirm-received',
      (id, user) => service.confirmReceived(user, id),
    ],
    [
      'admin shipped → completed',
      (id) => admin.updateStatus(id, { status: 'completed' }),
    ],
  ])(
    '%s đơn COD: đơn completed, giao dịch success, có paid_at (B48)',
    async (_, act) => {
      const user = randomUUID();
      const id = await seedOrder(db.ds, { user_id: user, status: 'shipped' });
      await seedPayment(id, 'cod', 'pending');

      await act(id, user);

      expect(await statusOf(id)).toBe('completed');
      const p = await paymentOf(id);
      expect(p.status).toBe('success');
      expect(p.paid_at).toBeInstanceOf(Date);
    },
  );

  it('đơn PayOS đã success → completed, giao dịch không đổi, paid_at giữ nguyên (B48)', async () => {
    const user = randomUUID();
    const id = await seedOrder(db.ds, { user_id: user, status: 'shipped' });
    const paidAt = new Date('2026-12-01T03:00:00Z');
    await seedPayment(id, 'payos', 'success', paidAt);

    await service.confirmReceived(user, id);

    const p = await paymentOf(id);
    expect(p.status).toBe('success');
    expect(p.paid_at?.toISOString()).toBe(paidAt.toISOString());
  });

  it('ghi giao dịch lỗi → rollback: đơn vẫn shipped, giao dịch vẫn pending (B48)', async () => {
    const user = randomUUID();
    const id = await seedOrder(db.ds, { user_id: user, status: 'shipped' });
    await seedPayment(id, 'cod', 'pending');
    const broken = new OrderReceiveService(db.ds, noLock, {
      confirmCodByOrder: () => Promise.reject(new Error('db down')),
    } as unknown as PaymentCoreService);

    await expect(broken.confirmReceived(user, id)).rejects.toThrow('db down');
    expect(await statusOf(id)).toBe('shipped');
    expect((await paymentOf(id)).status).toBe('pending');
  });
});
