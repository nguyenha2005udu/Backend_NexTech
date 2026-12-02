import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateAddressDto, UpdateAddressDto } from '../address/address.dto';
import { UpdateMeDto } from './profile.dto';

// B44 (NT.IDENTITY v1.8 API_Spec §1.1): phone_number bỏ khoảng trắng rồi phải là số di động VN.
// Cùng tuỳ chọn ValidationPipe của bootstrapService (whitelist, forbidNonWhitelisted, transform).
type Dto =
  typeof UpdateMeDto | typeof CreateAddressDto | typeof UpdateAddressDto;

const base = (cls: Dto) =>
  cls === CreateAddressDto ? { full_address: '1 Lê Lợi' } : {};

async function check(cls: Dto, phone: unknown) {
  const dto = plainToInstance(cls, { ...base(cls), phone_number: phone });
  const errors = await validate(dto, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return {
    value: (dto as { phone_number?: unknown }).phone_number,
    messages: errors.flatMap((e) => Object.values(e.constraints ?? {})),
  };
}

describe.each([
  ['UpdateMeDto', UpdateMeDto],
  ['CreateAddressDto', CreateAddressDto],
  ['UpdateAddressDto', UpdateAddressDto],
])('%s — phone_number (B44)', (_name, cls) => {
  it.each([
    ['1234567890'],
    ['0123456789'],
    ['++++++++'],
    ['091234567'],
    ['09123456789'],
    ['+8491234567'],
    ['0912-345-678'],
  ])('%s → "Số điện thoại không hợp lệ"', async (phone) => {
    expect((await check(cls, phone)).messages).toEqual([
      'Số điện thoại không hợp lệ',
    ]);
  });

  it.each([
    ['0912345678', '0912345678'],
    ['0387654321', '0387654321'],
    ['+84912345678', '+84912345678'],
    ['0912 345 678', '0912345678'],
    [' +84 912 345 678 ', '+84912345678'],
  ])('%s → hợp lệ, lưu %s', async (phone, saved) => {
    const r = await check(cls, phone);
    expect(r.messages).toEqual([]);
    expect(r.value).toBe(saved);
  });

  it('không gửi → hợp lệ (tuỳ chọn như be/)', async () => {
    const dto = plainToInstance(cls, base(cls));
    expect(await validate(dto, { whitelist: true })).toEqual([]);
  });
});
