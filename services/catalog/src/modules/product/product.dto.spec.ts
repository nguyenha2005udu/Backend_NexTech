import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { QueryProductDto } from './product.dto';

// B42 (NT.CATALOG v1.8 API_Spec §1.1): định dạng ram, cpu. Sai → 400 trước khi chạm DB.
// Cùng tuỳ chọn với ValidationPipe của bootstrapService (whitelist, forbidNonWhitelisted).
async function errorsOf(query: unknown): Promise<string[]> {
  const errors = await validate(plainToInstance(QueryProductDto, query), {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return errors.map((e) => e.property);
}

describe('QueryProductDto — ram, cpu (B42)', () => {
  it.each([['8'], ['8,16'], ['4,6,8,12,16,24,32,48,64,128']])(
    'ram=%s → hợp lệ',
    async (ram) => {
      expect(await errorsOf({ ram })).toEqual([]);
    },
  );

  it.each([
    ['abc'],
    ['16GB'],
    ['8,'],
    ['8 16'],
    ['12345'],
    ['1,2,3,4,5,6,7,8,9,10,11'],
  ])('ram=%s → lỗi', async (ram) => {
    expect(await errorsOf({ ram })).toEqual(['ram']);
  });

  it.each([['Intel'], ['intel,AMD,Apple']])('cpu=%s → hợp lệ', async (cpu) => {
    expect(await errorsOf({ cpu })).toEqual([]);
  });

  it.each([['Intel1'], ['I'], ['Intel Core'], ['Intel,'], ["Intel'--"]])(
    'cpu=%s → lỗi',
    async (cpu) => {
      expect(await errorsOf({ cpu })).toEqual(['cpu']);
    },
  );
});
