import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreatePriceAlertDto } from './price-alert.dto';

// B43 (NT.CATALOG v1.8 API_Spec §1.3): target_price số nguyên ≥ 1 (VND, cột bigint).
async function errorsOf(body: unknown): Promise<string[]> {
  const errors = await validate(plainToInstance(CreatePriceAlertDto, body), {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return errors.map((e) => e.property);
}

const productId = '7b4b2c1e-2f0a-4d8e-9a8b-1c2d3e4f5a6b';

describe('CreatePriceAlertDto — target_price (B43)', () => {
  it.each([[1], [150000], ['150000']])('%p → hợp lệ', async (target_price) => {
    expect(await errorsOf({ product_id: productId, target_price })).toEqual([]);
  });

  it.each([[0], [-5], [1.5], ['abc'], [undefined]])(
    '%p → lỗi',
    async (target_price) => {
      expect(await errorsOf({ product_id: productId, target_price })).toEqual([
        'target_price',
      ]);
    },
  );
});
