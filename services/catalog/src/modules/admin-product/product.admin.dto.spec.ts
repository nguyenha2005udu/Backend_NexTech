import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  CreateProductSpecDto,
  UpdateProductSpecDto,
} from './product.admin.dto';

// B34 (sổ vấn đề, NT.CATALOG API_Spec §1 route 22, 23 v1.7): độ dài thông số khớp cột
// product_specs.spec_value varchar(255), spec_unit varchar(20). Dài hơn → 400 trước khi chạm DB.
// Cùng tuỳ chọn với ValidationPipe của bootstrapService (whitelist, forbidNonWhitelisted).
async function errorsOf(
  cls: typeof CreateProductSpecDto | typeof UpdateProductSpecDto,
  body: unknown,
): Promise<string[]> {
  const errors = await validate(plainToInstance(cls, body), {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return errors.map((e) => e.property);
}

const s = (n: number) => 'a'.repeat(n);

describe.each([
  ['CreateProductSpecDto', CreateProductSpecDto],
  ['UpdateProductSpecDto', UpdateProductSpecDto],
])('%s — độ dài khớp cột (B34)', (_name, cls) => {
  it('spec_value 255, spec_unit 20 ký tự → hợp lệ', async () => {
    expect(
      await errorsOf(cls, {
        spec_key: 'RAM',
        spec_value: s(255),
        spec_unit: s(20),
      }),
    ).toEqual([]);
  });

  it('spec_value 256 ký tự → lỗi spec_value', async () => {
    expect(
      await errorsOf(cls, { spec_key: 'RAM', spec_value: s(256) }),
    ).toEqual(['spec_value']);
  });

  it('spec_unit 21 ký tự → lỗi spec_unit', async () => {
    expect(
      await errorsOf(cls, {
        spec_key: 'RAM',
        spec_value: '16',
        spec_unit: s(21),
      }),
    ).toEqual(['spec_unit']);
  });
});
