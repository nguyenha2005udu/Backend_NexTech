import { LOAD_ACCOUNT_COUNT, loadAccounts } from './seed';

// Tài khoản đo tải (SEED_LOAD) — NT_Failure_Experiment_Guide, NT_Docker_Local_Guide §5.
// k6 đăng nhập loadNN@nextech.local và đặt hàng về địa chỉ id cố định, nên id và email phải ổn định.
describe('loadAccounts', () => {
  const accounts = loadAccounts(LOAD_ACCOUNT_COUNT);

  it('tạo đúng 50 tài khoản load01..load50', () => {
    expect(accounts).toHaveLength(50);
    expect(accounts[0].email).toBe('load01@nextech.local');
    expect(accounts[49].email).toBe('load50@nextech.local');
  });

  it('id người dùng và địa chỉ cố định, là UUID v4 hợp lệ', () => {
    const v4 =
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
    expect(accounts[0].userId).toBe('aaaaaaaa-0000-4000-9000-000000000001');
    expect(accounts[0].addressId).toBe('aaaaaaaa-0000-4000-9000-000000000101');
    expect(accounts[49].userId).toBe('aaaaaaaa-0000-4000-9000-000000000050');
    for (const a of accounts) {
      expect(a.userId).toMatch(v4);
      expect(a.addressId).toMatch(v4);
    }
  });

  it('không trùng id, email, id địa chỉ, và không đụng id seed demo', () => {
    const all = accounts.flatMap((a) => [a.userId, a.addressId, a.email]);
    expect(new Set(all).size).toBe(all.length);
    expect(all).not.toContain('aaaaaaaa-0000-4000-8000-000000000001');
    expect(all).not.toContain('aaaaaaaa-0000-4000-8000-000000000002');
    expect(all).not.toContain('aaaaaaaa-0000-4000-8000-000000000101');
  });

  it('số điện thoại đúng dạng di động VN 10 số', () => {
    for (const a of accounts) expect(a.phone).toMatch(/^0[35789]\d{8}$/);
  });
});
