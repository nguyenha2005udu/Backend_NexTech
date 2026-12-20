// Sinh services/<svc>/openapi.yaml từ code (guides/NT_OpenAPI_Postman_Guide.md §1).
//
//   node scripts/openapi/export.mjs            # cả 6 service
//   node scripts/openapi/export.mjs order      # một service
//
// Bước 1: biên dịch service vào dist-openapi/ bằng TypeScript API, gắn plugin @nestjs/swagger để suy ra
//         schema từ DTO (class-validator) và kiểu trả về. Build production vẫn là `tsc`, không đổi.
// Bước 2: dựng AppModule ở chế độ preview (không tạo provider, không kết nối DB/Redis/RabbitMQ),
//         lấy tài liệu OpenAPI rồi ghi YAML.
// Cần build @nextech/service-kit trước (npm run build -w @nextech/service-kit).
import { createRequire } from 'node:module';
import { rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const swaggerPlugin = require('@nestjs/swagger/plugin');
const yaml = require('js-yaml');

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SERVICES = {
  identity: 'NexTech identity-service: tài khoản, OTP, JWT, hồ sơ, sổ địa chỉ',
  catalog: 'NexTech catalog-service: sản phẩm, danh mục, tồn kho, đánh giá, cảnh báo giá',
  promotion: 'NexTech promotion-service: mã giảm giá, kiểm tra mã, dùng/nhả lượt',
  order: 'NexTech order-service: giỏ hàng, đặt hàng (saga), thanh toán, quản trị đơn',
  notification: 'NexTech notification-service: thông báo người dùng',
  assistant: 'NexTech assistant-service: hội thoại và trợ lý AI',
};

function compile(svc) {
  const dir = join(ROOT, 'services', svc);
  const outDir = join(dir, 'dist-openapi');
  rmSync(outDir, { recursive: true, force: true });
  const parsed = ts.getParsedCommandLineOfConfigFile(join(dir, 'tsconfig.build.json'), {}, {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic: (d) => {
      throw new Error(ts.flattenDiagnosticMessageText(d.messageText, '\n'));
    },
  });
  const options = {
    ...parsed.options,
    outDir,
    incremental: false,
    tsBuildInfoFile: undefined,
    declaration: false,
    sourceMap: false,
    noEmitOnError: false,
  };
  const program = ts.createProgram(parsed.fileNames, options);
  const result = program.emit(undefined, undefined, undefined, false, {
    before: [
      swaggerPlugin.before(
        { introspectComments: true, classValidatorShim: true, dtoFileNameSuffix: ['.dto.ts'] },
        program,
      ),
    ],
  });
  const errors = ts
    .getPreEmitDiagnostics(program)
    .concat(result.diagnostics)
    .filter((d) => d.category === ts.DiagnosticCategory.Error);
  if (errors.length) {
    const host = { getCanonicalFileName: (f) => f, getCurrentDirectory: () => dir, getNewLine: () => '\n' };
    throw new Error(ts.formatDiagnostics(errors.slice(0, 10), host));
  }
  return outDir;
}

async function exportDoc(svc) {
  const outDir = compile(svc);
  const { NestFactory } = require('@nestjs/core');
  const { RequestMethod } = require('@nestjs/common');
  const { DocumentBuilder, SwaggerModule } = require(require.resolve('@nestjs/swagger', { paths: [outDir] }));
  const { AppModule } = require(join(outDir, 'app.module.js'));

  const app = await NestFactory.create(AppModule, { preview: true, logger: false, abortOnError: false });
  // Giống bootstrapService (packages/service-kit/src/bootstrap.ts)
  app.setGlobalPrefix('api', {
    exclude: [
      { path: 'health', method: RequestMethod.ALL },
      { path: 'internal/{*path}', method: RequestMethod.ALL },
    ],
  });
  const config = new DocumentBuilder()
    .setTitle(`NexTech ${svc}-service`)
    .setDescription(
      `${SERVICES[svc]}.\n\n` +
        'Client gọi qua API Gateway (http://localhost:8080). Route /internal/* chỉ dùng trong mạng nội bộ, ' +
        'cần header X-Internal-Token. Mọi lỗi 4xx/5xx có dạng ErrorResponse (statusCode, code, message, error, request_id).',
    )
    .setVersion('1.0.0')
    .addServer('http://localhost:8080', 'Qua API Gateway')
    .addCookieAuth('access_token', { type: 'apiKey', in: 'cookie' }, 'access_token')
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }, 'bearer')
    .addApiKey({ type: 'apiKey', name: 'X-Internal-Token', in: 'header' }, 'internal')
    .build();
  const doc = SwaggerModule.createDocument(app, config, {
    operationIdFactory: (controllerKey, methodKey) => `${controllerKey}_${methodKey}`,
  });
  doc.components ??= {};
  doc.components.schemas ??= {};
  doc.components.schemas.ErrorResponse = {
    type: 'object',
    required: ['statusCode', 'code', 'message', 'request_id'],
    properties: {
      statusCode: { type: 'integer', example: 409 },
      code: { type: 'string', example: 'NT-CAT-1001', description: 'Mã lỗi hệ thống NT-<SERVICE>-<số>' },
      message: { type: 'string', example: 'Sản phẩm không đủ số lượng tồn kho khả dụng' },
      error: { type: 'string', example: 'Conflict' },
      request_id: { type: 'string', format: 'uuid' },
    },
  };
  await app.close();
  addCommonResponses(doc);

  const file = join(ROOT, 'services', svc, 'openapi.yaml');
  writeFileSync(
    file,
    '# Sinh tự động bởi scripts/openapi/export.mjs. Không sửa tay: sửa decorator trong code rồi chạy npm run openapi:export\n' +
      yaml.dump(doc, { noRefs: true, lineWidth: 120 }),
  );
  rmSync(outDir, { recursive: true, force: true });
  const paths = Object.keys(doc.paths);
  const ops = paths.reduce((n, p) => n + Object.keys(doc.paths[p]).length, 0);
  console.log(`${svc}: ${paths.length} path, ${ops} operation → ${file}`);
}

// Mức truy cập lấy từ bảng định tuyến thật của gateway (gateway/src/routes.ts), không khai lại.
// Cần build gateway trước (npm run build -w gateway); script npm openapi:export đã làm.
const { routes: gatewayRoutes } = require(join(ROOT, 'gateway', 'dist', 'routes.js'));

function accessOf(method, path) {
  const sample = path.replace(/\{[^}]+\}/g, 'x');
  const hit = gatewayRoutes.find(
    (r) => (!r.method || r.method === method.toUpperCase()) && r.pattern.test(sample),
  );
  return hit?.access;
}

const ERR = { $ref: '#/components/schemas/ErrorResponse' };
const errorBody = { 'application/json': { schema: ERR } };

function addIfMissing(op, status, description) {
  op.responses ??= {};
  if (!op.responses[status]) op.responses[status] = { description };
}

// Thêm phần dùng chung cho mọi operation, để không lặp decorator trong controller:
// - security và lỗi 401/403 của gateway theo mức truy cập
// - 400 NT-GEN-0001 khi có body (ValidationPipe whitelist + forbidNonWhitelisted)
// - 503/504 khi gateway không gọi được service đích
// - schema ErrorResponse cho mọi response 4xx/5xx
function addCommonResponses(doc) {
  for (const [path, item] of Object.entries(doc.paths)) {
    for (const [method, op] of Object.entries(item)) {
      // Route chưa có @ApiOperation thì lấy method + đường dẫn làm summary
      op.summary ??= `${method.toUpperCase()} ${path}`;
      if (path === '/health') {
        op.security = [];
        op.tags = ['health'];
        op.summary = 'Kiểm tra sức khoẻ service (DB và phụ thuộc cục bộ)';
        addIfMissing(op, '503', 'Một phụ thuộc cục bộ (DB, Redis, RabbitMQ) không sẵn sàng');
      } else if (path.startsWith('/internal')) {
        op.security = [{ internal: [] }];
        op.tags = ['internal'];
        addIfMissing(op, '401', 'NT-GEN-0002: thiếu hoặc sai X-Internal-Token');
      } else if (path.startsWith('/api')) {
        const access = accessOf(method, path);
        if (access) op['x-access'] = access;
        if (access === 'user' || access === 'admin') {
          op.security = [{ access_token: [] }, { bearer: [] }];
          addIfMissing(op, '401', 'NT-GW-0401: chưa đăng nhập hoặc phiên đăng nhập đã hết hạn');
        }
        if (access === 'optional') op.security = [{}, { access_token: [] }, { bearer: [] }];
        if (access === 'admin') addIfMissing(op, '403', 'NT-GW-0003: không đủ quyền (cần vai trò admin)');
        if (access === 'public') op.security = [];
        addIfMissing(op, '503', 'NT-GW-0503 / NT-GEN-0503: service đích hoặc service phụ thuộc không sẵn sàng');
        addIfMissing(op, '504', 'NT-GW-0504 / NT-GEN-0504: service đích hoặc service phụ thuộc quá thời gian chờ');
      }
      // ValidationPipe kiểm cả body, query và param
      if (op.requestBody || op.parameters?.length) {
        addIfMissing(op, '400', 'NT-GEN-0001: dữ liệu đầu vào không hợp lệ');
      }
      for (const [status, res] of Object.entries(op.responses ?? {})) {
        if (Number(status) >= 400 && !res.content) res.content = errorBody;
      }
    }
  }
}

const wanted = process.argv.slice(2);
const list = wanted.length ? wanted : Object.keys(SERVICES);
for (const svc of list) {
  if (!SERVICES[svc]) throw new Error(`Không có service ${svc}`);
  await exportDoc(svc);
}
