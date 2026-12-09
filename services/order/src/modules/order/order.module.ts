// Từ be/src/users/order/order.module.ts, phần xem đơn. Không có ProductImage, client nào:
// xem đơn chỉ đọc order_db (Processing_Flow §3). OrderReceiveService (B47) lấy OrderLockService từ RedisModule @Global,
// PaymentCoreService từ PaymentModule để ghi nhận thu tiền COD khi nhận hàng (B48).
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Order } from '../../database/entities/order.entity';
import { OrderItem } from '../../database/entities/order-item.entity';
import { PaymentModule } from '../payment/payment.module';
import { OrderController } from './order.controller';
import { OrderReceiveService } from './order-receive.service';
import { OrderService } from './order.service';

@Module({
  imports: [TypeOrmModule.forFeature([Order, OrderItem]), PaymentModule],
  controllers: [OrderController],
  providers: [OrderService, OrderReceiveService],
})
export class OrderModule {}
