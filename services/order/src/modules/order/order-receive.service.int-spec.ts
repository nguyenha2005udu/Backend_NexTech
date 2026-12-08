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
import type { PaymentCoreService } from '../payment/payment-core.service';
import { OrderReceiveService } from './order-receive.service';

// POSTGRES THẬT. Chạy: docker compose up -d postgres && npm run test:int -w services/order -- order-receive
// Sổ B47, NT.ORDER v1.11: số truy vấn Processing_Flow §4.1 (2, không tính BEGIN/COMMIT), đua người mua/admin.
// Khoá Redis thay bằng noLock: chỉ còn FOR UPDATE xếp hàng (khoá Redis thật: redis/order-lock.service.int-spec.ts).

jest.setTimeout(60_000);

describe('OrderReceiveService (Postgres thật)', () => {
  let db: TestDb;
  let service: OrderReceiveService;
  let admin: AdminOrderService;

  const statusOf = async (id: string) =>
    (await db.ds.getRepository(Order).findOneByOrFail({ id })).status;
  const errorOf = (p: Promise<unknown>) => p.catch((e: unknown) => e);

  beforeAll(async () => {
    db = await createTestDb();
    service = new OrderReceiveService(db.ds, noLock);
    // shipped → completed không gọi huỷ, không đụng giao dịch
    admin = new AdminOrderService(
      db.ds.getRepository(Order),
      db.ds,
      {} as OrderCancelService,
      {} as PaymentCoreService,
      noLock,
      noHold,
    );
  });

  afterAll(() => db.cleanup());

  beforeEach(async () => {
    await db.ds.query('TRUNCATE orders CASCADE');
  });

  it('đơn shipped của mình → completed; 2 truy vấn (khoá đọc, cập nhật)', async () => {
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
    expect(n).toBe(2);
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

  it('admin shipped → completed: 3 truy vấn (khoá đọc, save đọc lại, cập nhật; không đọc payments)', async () => {
    const id = await seedOrder(db.ds, {
      user_id: randomUUID(),
      status: 'shipped',
    });

    const q = countQueries();
    await admin.updateStatus(id, { status: 'completed' });
    const n = q.count;
    q.restore();

    expect(await statusOf(id)).toBe('completed');
    expect(n).toBe(3);
  });
});
