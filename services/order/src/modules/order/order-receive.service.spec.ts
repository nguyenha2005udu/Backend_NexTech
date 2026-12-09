import { BusinessException } from '@nextech/service-kit';
import type { DataSource, EntityManager } from 'typeorm';
import { Order, type OrderStatus } from '../../database/entities/order.entity';
import { OrderLockBusyError } from '../../database/db-lock-error';
import type { OrderLockService } from '../../redis/order-lock.service';
import type { PaymentCoreService } from '../payment/payment-core.service';
import { OrderReceiveService } from './order-receive.service';

// PUT /api/orders/:id/confirm-received — NT.ORDER v1.11 API_Spec §1 route 13, Component_Class_Design §7 (sổ B47).
// B48 (v1.12): đơn COD ghi nhận thu tiền (confirmCodByOrder) trong cùng transaction.
// Số truy vấn, đua người mua/admin với Postgres thật: order-receive.service.int-spec.ts.

const UPDATED = new Date('2026-12-08T10:00:00Z');

describe('OrderReceiveService.confirmReceived', () => {
  // UPDATE … RETURNING updated_at qua QueryBuilder (không dùng save: save đọc lại đơn, thêm 1 truy vấn)
  const qb = {
    update: jest.fn(),
    set: jest.fn(),
    where: jest.fn(),
    returning: jest.fn(),
    execute: jest.fn(),
  };
  const m = { findOne: jest.fn(), createQueryBuilder: jest.fn(() => qb) };
  const ds = {
    transaction: jest.fn((cb: (em: EntityManager) => Promise<unknown>) =>
      cb(m as unknown as EntityManager),
    ),
  };
  const lock = { withOrderLock: jest.fn() };
  const paymentCore = { confirmCodByOrder: jest.fn() };
  const service = new OrderReceiveService(
    ds as unknown as DataSource,
    lock as unknown as OrderLockService,
    paymentCore as unknown as PaymentCoreService,
  );

  const givenOrder = (status: OrderStatus | null) =>
    m.findOne.mockResolvedValue(
      status ? ({ id: 'o1', user_id: 'u1', status } as Order) : null,
    );
  const errorOf = (p: Promise<unknown>) => p.catch((e: unknown) => e);

  beforeEach(() => {
    jest.clearAllMocks();
    for (const fn of [qb.update, qb.set, qb.where, qb.returning]) {
      fn.mockReturnValue(qb);
    }
    qb.execute.mockResolvedValue({ raw: [{ updated_at: UPDATED }] });
    paymentCore.confirmCodByOrder.mockResolvedValue(true);
    lock.withOrderLock.mockImplementation(
      (_id: string, fn: () => Promise<unknown>) => fn(),
    );
  });

  it('đơn shipped của mình → completed, trả { id, status, updated_at }', async () => {
    givenOrder('shipped');

    await expect(service.confirmReceived('u1', 'o1')).resolves.toEqual({
      id: 'o1',
      status: 'completed',
      updated_at: UPDATED,
    });
    expect(qb.update).toHaveBeenCalledWith(Order);
    expect(qb.set).toHaveBeenCalledWith({ status: 'completed' });
    expect(qb.where).toHaveBeenCalledWith('id = :id', { id: 'o1' });
    expect(qb.returning).toHaveBeenCalledWith(['updated_at']);
  });

  it('ghi nhận thu tiền COD bằng manager của transaction (B48)', async () => {
    givenOrder('shipped');
    await service.confirmReceived('u1', 'o1');
    expect(paymentCore.confirmCodByOrder).toHaveBeenCalledWith(m, 'o1');
  });

  it('ghi giao dịch lỗi → lỗi lan ra để transaction rollback (B48)', async () => {
    givenOrder('shipped');
    paymentCore.confirmCodByOrder.mockRejectedValue(new Error('db down'));
    await expect(service.confirmReceived('u1', 'o1')).rejects.toThrow(
      'db down',
    );
  });

  it('bọc withOrderLock theo id đơn, khoá dòng theo id + user_id (BR-20)', async () => {
    givenOrder('shipped');
    await service.confirmReceived('u1', 'o1');

    expect(lock.withOrderLock).toHaveBeenCalledWith('o1', expect.any(Function));
    expect(m.findOne).toHaveBeenCalledWith(Order, {
      where: { id: 'o1', user_id: 'u1' },
      lock: { mode: 'pessimistic_write' },
    });
  });

  it.each<OrderStatus>([
    'processing',
    'pending',
    'paid',
    'completed',
    'cancelled',
    'failed',
  ])('đơn %s → 400 NT-ORD-1007, không ghi (BR-06)', async (status) => {
    givenOrder(status);

    const err = await errorOf(service.confirmReceived('u1', 'o1'));
    expect(err).toBeInstanceOf(BusinessException);
    expect((err as BusinessException).getStatus()).toBe(400);
    expect((err as BusinessException).code).toBe('NT-ORD-1007');
    expect((err as BusinessException).message).toBe(
      `Không thể chuyển đơn từ "${status}" sang "completed"`,
    );
    expect(qb.execute).not.toHaveBeenCalled();
    expect(paymentCore.confirmCodByOrder).not.toHaveBeenCalled();
  });

  it('không có hoặc đơn của người khác → 404 NT-ORD-1006', async () => {
    givenOrder(null);

    const err = await errorOf(service.confirmReceived('u1', 'o1'));
    expect((err as BusinessException).getStatus()).toBe(404);
    expect((err as BusinessException).code).toBe('NT-ORD-1006');
  });

  it('khoá đơn bận → 409 NT-ORD-1012, không mở transaction (BR-20)', async () => {
    lock.withOrderLock.mockRejectedValue(new OrderLockBusyError());

    const err = await errorOf(service.confirmReceived('u1', 'o1'));
    expect((err as BusinessException).getStatus()).toBe(409);
    expect((err as BusinessException).code).toBe('NT-ORD-1012');
    expect(ds.transaction).not.toHaveBeenCalled();
  });
});
