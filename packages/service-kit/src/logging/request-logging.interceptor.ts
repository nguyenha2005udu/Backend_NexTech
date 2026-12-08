import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable, tap } from 'rxjs';
import { currentRequestId } from '../context/request-context';

export const RESPONSE_TIME_HEADER = 'X-Response-Time';

// /health bị Docker gọi vài giây một lần: ghi log sẽ lấp hết log thật.
const SKIP_PATHS = ['/health'];

/**
 * Đo thời gian xử lý của mỗi request HTTP, ghi một dòng log
 * `GET /api/orders 200 12ms rid=<request_id>` và trả header `X-Response-Time`.
 *
 * Dùng Interceptor (không phải middleware) vì nó bọc đúng phần handler của Nest:
 * thấy được cả kết quả trả về lẫn exception trước khi AllExceptionsFilter đổi
 * exception thành body lỗi, nên ghi được mã trạng thái thật của lỗi. Đăng ký một lần
 * trong bootstrapService nên cả 6 service đều có, không phải viết log trong từng controller.
 */
@Injectable()
export class RequestLoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();

    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const path = req.originalUrl ?? req.url;
    if (SKIP_PATHS.some((p) => path === p || path.startsWith(`${p}?`))) {
      return next.handle();
    }

    const startedAt = process.hrtime.bigint();
    const elapsedMs = () =>
      Number((process.hrtime.bigint() - startedAt) / 1_000_000n);

    const requestId = currentRequestId() ?? '-';

    const stamp = (): number => {
      const ms = elapsedMs();
      if (!res.headersSent) res.setHeader(RESPONSE_TIME_HEADER, `${ms}ms`);
      return ms;
    };

    const log = (status: number, ms: number) => {
      const line = `${req.method} ${path} ${status} ${ms}ms rid=${requestId}`;
      if (status >= 500) this.logger.error(line);
      else if (status >= 400) this.logger.warn(line);
      else this.logger.log(line);
    };

    return next.handle().pipe(
      tap({
        // Nest đặt mã trạng thái (200/201/@HttpCode) trước khi gọi interceptor.
        next: () => log(res.statusCode, stamp()),
        // Lỗi: AllExceptionsFilter mới quyết định mã trạng thái (kể cả lỗi không phải HttpException),
        // nên chờ response gửi xong rồi mới ghi log với mã thật.
        error: () => {
          const ms = stamp();
          res.once('finish', () => log(res.statusCode, ms));
        },
      }),
    );
  }
}
