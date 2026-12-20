import * as bcrypt from 'bcrypt';
import { DataSource } from 'typeorm';
import { Address } from './entities/address.entity';
import { User } from './entities/user.entity';

// Tài khoản demo — guides/NT_Docker_Local_Guide.md §5. Id cố định để service khác, Postman, thí nghiệm dùng chung.
export const SEED_ADMIN_ID = 'aaaaaaaa-0000-4000-8000-000000000001';
export const SEED_BUYER_ID = 'aaaaaaaa-0000-4000-8000-000000000002';
export const SEED_BUYER_ADDRESS_ID = 'aaaaaaaa-0000-4000-8000-000000000101';

/**
 * Idempotent: INSERT ... ON CONFLICT DO NOTHING cho user rồi địa chỉ, trong một transaction.
 * Chạy lại không đổi tài khoản đã có (kể cả mật khẩu đã đổi). Trả số user vừa thêm.
 */
export async function seedDemo(ds: DataSource): Promise<number> {
  // bcrypt cost 10 như AuthService.register
  const [adminHash, buyerHash] = await Promise.all([
    bcrypt.hash('Admin@123', 10),
    bcrypt.hash('Buyer@123', 10),
  ]);

  return ds.transaction(async (m) => {
    const users = await m
      .createQueryBuilder()
      .insert()
      .into(User)
      .values([
        {
          id: SEED_ADMIN_ID,
          email: 'admin@nextech.local',
          full_name: 'Quản trị NexTech',
          password_hash: adminHash,
          auth_provider: 'local',
          role: 'admin',
          is_verified: true,
        },
        {
          id: SEED_BUYER_ID,
          email: 'buyer@nextech.local',
          full_name: 'Người mua Demo',
          password_hash: buyerHash,
          auth_provider: 'local',
          role: 'user',
          is_verified: true,
        },
      ])
      .orIgnore()
      .returning('id')
      .execute();

    await m
      .createQueryBuilder()
      .insert()
      .into(Address)
      .values({
        id: SEED_BUYER_ADDRESS_ID,
        user_id: SEED_BUYER_ID,
        full_address:
          '1 Đại Cồ Việt, Phường Bách Khoa, Quận Hai Bà Trưng, Hà Nội',
        recipient_name: 'Người mua Demo',
        phone_number: '0900000002',
        is_default: true,
      })
      .orIgnore()
      .execute();

    return (users.raw as unknown[]).length;
  });
}

// Tài khoản đo tải (SEED_LOAD=true) — NT_Docker_Local_Guide §5, NT_Failure_Experiment_Guide.
// Mỗi người một giỏ, nên k6 dùng nhiều tài khoản để các VU không giành nhau một giỏ.
export const LOAD_ACCOUNT_COUNT = 50;
const LOAD_PASSWORD = 'Load@123';

export interface LoadAccount {
  userId: string;
  addressId: string;
  email: string;
  phone: string;
}

/** loadNN@nextech.local. Id dải `aaaaaaaa-0000-4000-9000-…` để không đụng seed demo (dải `-8000-`) */
export function loadAccounts(count: number): LoadAccount[] {
  return Array.from({ length: count }, (_, i) => {
    const n = i + 1;
    const nn = String(n).padStart(2, '0');
    return {
      userId: `aaaaaaaa-0000-4000-9000-${String(n).padStart(12, '0')}`,
      addressId: `aaaaaaaa-0000-4000-9000-${String(100 + n).padStart(12, '0')}`,
      email: `load${nn}@nextech.local`,
      phone: `09100000${nn}`,
    };
  });
}

/** Idempotent như seedDemo: ON CONFLICT DO NOTHING, chạy lại không đổi gì. Trả số user vừa thêm */
export async function seedLoad(ds: DataSource): Promise<number> {
  const accounts = loadAccounts(LOAD_ACCOUNT_COUNT);
  // Cùng mật khẩu nên băm một lần (bcrypt cost 10 như AuthService.register)
  const hash = await bcrypt.hash(LOAD_PASSWORD, 10);

  return ds.transaction(async (m) => {
    const users = await m
      .createQueryBuilder()
      .insert()
      .into(User)
      .values(
        accounts.map((a) => ({
          id: a.userId,
          email: a.email,
          full_name: `Tài khoản tải ${a.email.slice(4, 6)}`,
          password_hash: hash,
          auth_provider: 'local' as const,
          role: 'user' as const,
          is_verified: true,
        })),
      )
      .orIgnore()
      .returning('id')
      .execute();

    await m
      .createQueryBuilder()
      .insert()
      .into(Address)
      .values(
        accounts.map((a) => ({
          id: a.addressId,
          user_id: a.userId,
          full_address: '1 Đại Cồ Việt, Phường Bách Khoa, Hà Nội',
          recipient_name: `Tài khoản tải ${a.email.slice(4, 6)}`,
          phone_number: a.phone,
          is_default: true,
        })),
      )
      .orIgnore()
      .execute();

    return (users.raw as unknown[]).length;
  });
}
