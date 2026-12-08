import {
  Body,
  Controller,
  Get,
  HttpCode,
  INestApplication,
  Logger,
  Module,
  NotFoundException,
  Post,
} from '@nestjs/common';
import { IsString } from 'class-validator';
import request from 'supertest';
import { bootstrapService } from '../bootstrap';
import { BusinessException } from '../errors/business.exception';
import { HealthModule } from '../health/health.module';

class CreateDto {
  @IsString()
  name: string;
}

@Controller('items')
class ItemsController {
  @Get()
  list() {
    return [{ id: 1 }];
  }

  @Post()
  create(@Body() dto: CreateDto) {
    return dto;
  }

  @Post('archive')
  @HttpCode(204)
  archive() {
    return undefined;
  }

  @Get('missing')
  missing() {
    throw new NotFoundException('Không có');
  }

  @Get('conflict')
  conflict() {
    throw new BusinessException(409, 'NT-ORD-1001', 'Đơn đang được xử lý');
  }

  @Get('crash')
  crash() {
    throw new Error('lỗi lạ');
  }
}

@Module({
  imports: [HealthModule.forRoot({ service: 'demo', checks: [] })],
  controllers: [ItemsController],
})
class DemoModule {}

let app: INestApplication;
let http: ReturnType<typeof request>;
let logSpy: jest.SpyInstance;
let warnSpy: jest.SpyInstance;
let errorSpy: jest.SpyInstance;

const httpLines = (spy: jest.SpyInstance): string[] =>
  spy.mock.calls
    .map((args: unknown[]) => args[0])
    .filter(
      (msg): msg is string =>
        typeof msg === 'string' && / \d{3} \d+ms rid=/.test(msg),
    );

// Log khi lỗi được ghi lúc response 'finish' — chờ thêm một nhịp event loop.
const flush = () => new Promise((resolve) => setImmediate(resolve));

beforeAll(async () => {
  Logger.overrideLogger(false);
  app = await bootstrapService(DemoModule, { name: 'demo', port: 0 });
  http = request(await app.getUrl());
});

afterAll(async () => {
  await app.close();
  Logger.overrideLogger(['log', 'error', 'warn']);
});

beforeEach(() => {
  logSpy = jest.spyOn(Logger.prototype, 'log');
  warnSpy = jest.spyOn(Logger.prototype, 'warn');
  errorSpy = jest.spyOn(Logger.prototype, 'error');
});

afterEach(() => jest.restoreAllMocks());

describe('RequestLoggingInterceptor', () => {
  it('request thành công: header X-Response-Time và một dòng log kèm request_id', async () => {
    const res = await http.get('/api/items').set('X-Request-ID', 'rid-1');

    expect(res.status).toBe(200);
    expect(res.headers['x-response-time']).toMatch(/^\d+ms$/);
    expect(httpLines(logSpy)).toEqual([
      expect.stringMatching(/^GET \/api\/items 200 \d+ms rid=rid-1$/),
    ]);
  });

  it('ghi đúng mã 201 của POST và mã đặt bằng @HttpCode', async () => {
    await http.post('/api/items').send({ name: 'a' });
    await http.post('/api/items/archive');

    expect(httpLines(logSpy)).toEqual([
      expect.stringMatching(/^POST \/api\/items 201 /),
      expect.stringMatching(/^POST \/api\/items\/archive 204 /),
    ]);
  });

  it('lỗi 4xx ghi mức warn với mã thật, body lỗi vẫn do AllExceptionsFilter trả', async () => {
    const res = await http
      .get('/api/items/conflict')
      .set('X-Request-ID', 'rid-9');
    await http.get('/api/items/missing');
    await flush();

    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({
      code: 'NT-ORD-1001',
      request_id: 'rid-9',
    });
    expect(res.headers['x-response-time']).toMatch(/^\d+ms$/);
    expect(httpLines(warnSpy)).toEqual([
      expect.stringMatching(/^GET \/api\/items\/conflict 409 \d+ms rid=rid-9$/),
      expect.stringMatching(/^GET \/api\/items\/missing 404 /),
    ]);
  });

  it('lỗi không phải HttpException ghi mức error với mã 500', async () => {
    const res = await http.get('/api/items/crash');
    await flush();

    expect(res.status).toBe(500);
    expect(httpLines(errorSpy)).toEqual([
      expect.stringMatching(/^GET \/api\/items\/crash 500 /),
    ]);
  });

  it('dữ liệu sai bị ValidationPipe chặn: ghi 400', async () => {
    await http.post('/api/items').send({ name: 1 });
    await flush();

    expect(httpLines(warnSpy)).toEqual([
      expect.stringMatching(/^POST \/api\/items 400 /),
    ]);
  });

  it('bỏ qua /health để không lấp log', async () => {
    const res = await http.get('/health');

    expect(res.status).toBe(200);
    expect(res.headers['x-response-time']).toBeUndefined();
    expect(httpLines(logSpy)).toEqual([]);
  });
});
