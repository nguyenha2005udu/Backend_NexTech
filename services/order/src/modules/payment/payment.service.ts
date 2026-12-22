// Chép từ be/src/users/payment/payment.service.ts. Đổi theo NT.PAYMENT API_Spec §1, Component_Class_Design §2 (v2.7):
// - create: sinh và LƯU orderCode TRƯỚC khi gọi PayOS (be/ lưu sau, sổ A2); dòng failed được dùng lại, mã cũ đẩy
//   vào previous_transaction_ids thay vì xoá; PayOS lỗi/timeout → 503 NT-PAY-1006 (be/ 400 kèm lỗi PayOS), giữ mã.
//   Chống đua với job huỷ quá hạn bằng UPDATE orders có điều kiện trong transaction ghi giao dịch, không khoá Redis
//   (sổ A7, NT.ORDER_HOLD API_Spec §2): COD dừng hạn (payment_expires_at NULL). Thêm NT-PAY-1010, expires_at,
//   expiredAt gửi PayOS (BR-19). Không giữ transaction khi gọi PayOS. T3.10: COD gỡ hẹn sau commit.
//   v2.11 (sổ B49): giao dịch PayOS còn pending mà khách tạo lại (rời màn QR, app tắt) → resumePayos trả lại link cũ
//   thay vì 409; be/ chặn mọi giao dịch chưa failed nên đơn kẹt tới khi hết hạn. Đọc đơn + giao dịch một câu.
// - getStatus: giữ cơ chế chủ động hỏi PayOS; PAID đi qua markSuccess với giao dịch đã đọc (khỏi tra lại).
//   v2.11: markFailed theo mã PayOS vừa hỏi, không theo id: link cũ đã huỷ không đánh failed link mới.
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import type { PayOS } from '@payos/node';
import { DataSource, EntityManager, Repository } from 'typeorm';
import type { PayosConfig } from '../../config/configuration';
import { PAYOS_CLIENT } from '../../config/payos';
import { Order } from '../../database/entities/order.entity';
import { Payment } from '../../database/entities/payment.entity';
import { isUniqueViolation } from '../../database/unique-violation';
import {
  lockBusyTo409,
  orderNotPayable,
  paymentExists,
  paymentExpired,
  paymentForbidden,
  paymentNotFound,
  paymentOrderNotFound,
  providerFailed,
} from '../../errors';
import { HoldScheduleService } from '../order-hold/hold-schedule.service';
import { PaymentCoreService } from './payment-core.service';
import { CreatePaymentDto } from './payment.dto';
import { generateProviderOrderCode } from './provider-order-code.util';

// payments.order_id UNIQUE (một đơn tối đa một giao dịch) — tên ràng buộc trong migration Init
const UQ_PAYMENT_ORDER = 'REL_b2f7b823a21562eeca20e72b00';

// PayOS trả các trạng thái này thì link không còn dùng được (be/)
const DEAD_LINK = ['CANCELLED', 'EXPIRED', 'FAILED'];

/** Phần của link PayOS mà client cần để hiện QR, mở cổng thanh toán */
interface PayosLink {
  checkoutUrl: string;
  qrCode?: string | null;
}

@Injectable()
export class PaymentService {
  private readonly cfg: PayosConfig;

  constructor(
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(Payment)
    private readonly paymentRepo: Repository<Payment>,
    private readonly dataSource: DataSource,
    @Inject(PAYOS_CLIENT) private readonly payos: PayOS,
    private readonly paymentCore: PaymentCoreService,
    config: ConfigService,
    private readonly hold: HoldScheduleService,
  ) {
    this.cfg = config.getOrThrow<PayosConfig>('payos');
  }

  // POST /api/payments
  async create(userId: string, dto: CreatePaymentDto) {
    // payment một-một: nối cùng câu với đơn
    const order = await this.orderRepo
      .createQueryBuilder('o')
      .leftJoinAndSelect('o.payment', 'p')
      .where('o.id = :id AND o.user_id = :userId', {
        id: dto.order_id,
        userId,
      })
      .getOne();
    if (!order) throw paymentOrderNotFound();
    if (order.status !== 'pending') throw orderNotPayable(order.status);

    const existing = order.payment ?? null;
    const isPayos = dto.method === 'payos';
    const resumable =
      isPayos && existing?.method === 'payos' && existing.status === 'pending';
    if (existing && existing.status !== 'failed' && !resumable) {
      throw paymentExists();
    }
    if (expired(order.payment_expires_at)) throw paymentExpired();

    if (resumable) {
      const link = await this.resumePayos(existing);
      if (link) return createdBody(order, existing.id, dto.method, link);
      // Link cũ không dùng được nữa, giao dịch đã failed → tạo link mới như bên dưới
    }

    const orderCode = isPayos ? generateProviderOrderCode() : null;

    const paymentId = await this.dataSource
      .transaction(async (m) => {
        await this.holdOrder(m, order.id, !isPayos);
        return this.writePayment(m, order, existing, dto.method, orderCode);
      })
      .catch((err: unknown) => {
        // Hai lần tạo đồng thời cho cùng đơn: lần sau vướng unique order_id
        if (isUniqueViolation(err, UQ_PAYMENT_ORDER)) throw paymentExists();
        throw err;
      });
    // COD đã dừng hạn (payment_expires_at NULL trong transaction) → gỡ hẹn sau commit (BR-19)
    if (!isPayos) await this.hold.unschedule(order.id);

    const link =
      orderCode === null
        ? null
        : await this.createLink(paymentId, order, orderCode);
    return createdBody(order, paymentId, dto.method, link);
  }

  // GET /api/payments/:id/status
  async getStatus(userId: string, paymentId: string) {
    // be/ dùng relations: { order: true }; findOne + relations sinh 2 câu (DISTINCT … LIMIT rồi lấy dữ liệu),
    // getOne một câu cho cùng kết quả (detail ≤ 3, non-functional §1)
    const payment = await this.paymentRepo
      .createQueryBuilder('payment')
      .innerJoinAndSelect('payment.order', 'order')
      .where('payment.id = :id', { id: paymentId })
      .getOne();
    if (!payment) throw paymentNotFound();
    if (payment.order.user_id !== userId) throw paymentForbidden();

    // Webhook PayOS không gọi được vào localhost, nên khi giao dịch payos còn 'pending' ta CHỦ ĐỘNG hỏi PayOS
    // trạng thái thật rồi đồng bộ vào DB (be/). Không chờ khoá đơn (waitMs 0, T3.9): bận thì rơi vào catch dưới, trả trạng thái đang lưu.
    if (
      payment.method === 'payos' &&
      payment.status === 'pending' &&
      payment.transaction_id
    ) {
      try {
        const info = await this.payos.paymentRequests.get(
          Number(payment.transaction_id),
        );
        const response = info as unknown as Record<string, unknown>;
        if (info.status === 'PAID') {
          const r = await this.paymentCore.markSuccess(
            {
              found: { id: payment.id, order_id: payment.order_id },
              gatewayResponse: response,
              paidAmount: info.amountPaid,
            },
            { waitMs: 0 },
          );
          payment.status = r.status;
          payment.paid_at = r.paid_at;
        } else if (DEAD_LINK.includes(info.status)) {
          const r = await this.paymentCore.markFailed({
            transactionId: payment.transaction_id,
            gatewayResponse: response,
          });
          payment.status = r.status;
        }
      } catch {
        // Lỗi khi hỏi PayOS (hoặc ghi nhận) → giữ nguyên, lần poll sau thử lại (be/)
      }
    }

    return {
      id: payment.id,
      status: payment.status,
      paid_at: payment.paid_at,
      transaction_id: payment.transaction_id,
    };
  }

  /**
   * Khách tạo lại giao dịch PayOS còn pending (sổ B49). Hỏi PayOS ngoài transaction rồi:
   * - PAID → ghi nhận tiền, báo đơn đã thanh toán. Không bao giờ tạo link mới khi tiền đã vào.
   * - Link còn hiệu lực, hoặc không hỏi được PayOS → trả link đã lưu. Không tạo link thứ hai: khách có thể trả hai lần.
   * - Link đã huỷ/hết hạn, hoặc chưa từng lưu được link → giao dịch failed, trả null để bên gọi tạo link mới.
   */
  private async resumePayos(payment: Payment): Promise<PayosLink | null> {
    const code = payment.transaction_id;
    if (!code) throw paymentExists();
    const info = await this.payos.paymentRequests
      .get(Number(code))
      .catch(() => null);

    if (info?.status === 'PAID') {
      await this.paymentCore
        .markSuccess(
          {
            found: { id: payment.id, order_id: payment.order_id },
            gatewayResponse: info,
            paidAmount: info.amountPaid,
          },
          { waitMs: 0 },
        )
        .catch(lockBusyTo409);
      throw orderNotPayable('paid');
    }

    const dead = info !== null && DEAD_LINK.includes(info.status);
    if (!dead) {
      const link = savedLink(payment);
      if (link) return link;
    }
    // Theo mã PayOS: request khác vừa đổi sang mã mới thì không khớp dòng nào, không đè link mới của họ
    if (!(await this.releaseCode(code, dead))) throw paymentExists();
    // Chưa lưu link nghĩa là khách chưa từng nhận link này; huỷ cho sạch, lỗi thì bỏ qua (mã cũ vẫn tra được)
    if (!dead) {
      await this.payos.paymentRequests.cancel(Number(code)).catch(() => null);
    }
    return null;
  }

  /**
   * pending → failed theo mã PayOS; false khi không đổi được. Chưa chắc link đã chết thì chỉ đổi dòng không có link và
   * đủ cũ: dòng mới tạo có thể đang chờ PayOS trả lời ở request khác. So giờ bằng đồng hồ DB (cột không có múi giờ).
   */
  private async releaseCode(code: string, dead: boolean): Promise<boolean> {
    const qb = this.paymentRepo
      .createQueryBuilder()
      .update(Payment)
      .set({ status: 'failed' })
      .where("transaction_id = :code AND status = 'pending'", { code });
    if (!dead) {
      qb.andWhere('gateway_response IS NULL').andWhere(
        'updated_at < LOCALTIMESTAMP - make_interval(secs => :secs)',
        { secs: (this.cfg.timeoutMs * 2) / 1000 },
      );
    }
    const r = await qb.execute();
    return (r.affected ?? 0) > 0;
  }

  /**
   * Giữ chỗ đơn trong transaction ghi giao dịch (NT.ORDER_HOLD API_Spec §2): còn pending và chưa quá hạn mới ghi.
   * Câu UPDATE khoá dòng tới hết transaction, job huỷ quá hạn phải chờ. COD dừng hạn; PayOS chỉ chạm updated_at.
   */
  private async holdOrder(
    m: EntityManager,
    orderId: string,
    stopHold: boolean,
  ): Promise<void> {
    const r = await m
      .createQueryBuilder()
      .update(Order)
      .set(
        stopHold
          ? { payment_expires_at: null }
          : { updated_at: () => 'CURRENT_TIMESTAMP' },
      )
      .where('id = :id', { id: orderId })
      .andWhere("status = 'pending'")
      .andWhere('(payment_expires_at IS NULL OR payment_expires_at > now())')
      .execute();
    if (r.affected) return;

    // Bên khác vừa đổi đơn (huỷ, job quá hạn) giữa lúc kiểm và lúc ghi
    const now = await m.findOneByOrFail(Order, { id: orderId });
    if (now.status !== 'pending') throw orderNotPayable(now.status);
    throw paymentExpired();
  }

  // Một câu ghi: dòng mới, hoặc dùng lại dòng failed (đổi phương thức, mã mới, mã cũ vào previous_transaction_ids)
  private async writePayment(
    m: EntityManager,
    order: Order,
    existing: Payment | null,
    method: 'cod' | 'payos',
    orderCode: number | null,
  ): Promise<string> {
    const values = {
      method,
      amount: order.total,
      currency: 'VND',
      status: 'pending' as const,
      transaction_id: orderCode === null ? null : String(orderCode),
      gateway_response: null,
      paid_at: null,
    };
    if (!existing) {
      const r = await m.insert(Payment, { order_id: order.id, ...values });
      return String(r.identifiers[0].id);
    }
    const previous = existing.transaction_id
      ? [...existing.previous_transaction_ids, existing.transaction_id]
      : existing.previous_transaction_ids;
    // WHERE status='failed': lần tạo song song thứ hai không ghi đè lần đầu
    const r = await m.update(
      Payment,
      { id: existing.id, status: 'failed' },
      { ...values, previous_transaction_ids: previous },
    );
    if (!r.affected) throw paymentExists();
    return existing.id;
  }

  // Gọi PayOS ngoài transaction. Mã đã lưu nên timeout mà PayOS vẫn tạo link thì webhook vẫn tìm ra giao dịch.
  private async createLink(paymentId: string, order: Order, orderCode: number) {
    try {
      const link = await this.payos.paymentRequests.create({
        orderCode,
        amount: Math.round(Number(order.total)),
        description: `Thanh toan #${paymentId}`.slice(0, 25),
        returnUrl: this.cfg.returnUrl,
        cancelUrl: this.cfg.cancelUrl,
        // Link hết hạn cùng lúc với hạn giữ hàng (BR-19); giây
        ...(order.payment_expires_at
          ? { expiredAt: Math.floor(order.payment_expires_at.getTime() / 1000) }
          : {}),
      });
      await this.paymentRepo.update(
        { id: paymentId, status: 'pending' },
        { gateway_response: link },
      );
      return link;
    } catch {
      // Giữ transaction_id: lần thử lại sinh mã mới, mã này vào previous_transaction_ids. Không đưa lỗi PayOS
      // ra client (security-policy §5)
      await this.paymentRepo.update(
        { id: paymentId, status: 'pending' },
        { status: 'failed' },
      );
      throw providerFailed();
    }
  }
}

// Link lưu ở createLink; giao dịch pending chỉ có thể chứa đúng dữ liệu này hoặc null
function savedLink(payment: Payment): PayosLink | null {
  const saved = payment.gateway_response;
  if (typeof saved?.checkoutUrl !== 'string') return null;
  return {
    checkoutUrl: saved.checkoutUrl,
    qrCode: typeof saved.qrCode === 'string' ? saved.qrCode : null,
  };
}

function createdBody(
  order: Order,
  paymentId: string,
  method: CreatePaymentDto['method'],
  link: PayosLink | null,
) {
  return {
    id: paymentId,
    order_id: order.id,
    method,
    amount: order.total,
    currency: 'VND',
    status: 'pending' as const,
    payment_url: link?.checkoutUrl ?? null,
    // Chuỗi VietQR để FE render mã QR ngay trong app (quét bằng app ngân hàng) — như be/
    qr_code: link?.qrCode ?? null,
    // PayOS: bằng hạn giữ hàng (hạn vẫn chạy); COD: đã dừng hạn
    expires_at: method === 'payos' ? order.payment_expires_at : null,
  };
}

function expired(at: Date | null): boolean {
  return at !== null && at.getTime() <= Date.now();
}
