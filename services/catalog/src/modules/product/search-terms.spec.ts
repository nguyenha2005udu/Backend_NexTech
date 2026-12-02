import { MAX_SEARCH_TERMS, toLikeTerms } from './search-terms';

// B41 (NT.CATALOG v1.8 API_Spec §1.1): tách từ khoá, thoát ký tự LIKE
describe('toLikeTerms', () => {
  it('tách theo khoảng trắng, bỏ khoảng trắng thừa, bọc %…%', () => {
    expect(toLikeTerms('  tai   nghe sony ')).toEqual([
      '%tai%',
      '%nghe%',
      '%sony%',
    ]);
  });

  it('chuỗi rỗng hoặc chỉ khoảng trắng → [] (không lọc)', () => {
    expect(toLikeTerms('')).toEqual([]);
    expect(toLikeTerms('   ')).toEqual([]);
  });

  it('thoát \\ % _ để khớp đúng ký tự (Postgres mặc định ESCAPE \\)', () => {
    expect(toLikeTerms('%')).toEqual(['%\\%%']);
    expect(toLikeTerms('a_b')).toEqual(['%a\\_b%']);
    expect(toLikeTerms('c:\\x')).toEqual(['%c:\\\\x%']);
  });

  it(`lấy tối đa ${MAX_SEARCH_TERMS} từ đầu`, () => {
    expect(toLikeTerms('a b c d e f g')).toEqual([
      '%a%',
      '%b%',
      '%c%',
      '%d%',
      '%e%',
    ]);
  });

  it('dấu nháy kép không phải ký tự đặc biệt của LIKE → giữ nguyên', () => {
    expect(toLikeTerms('14"')).toEqual(['%14"%']);
  });
});
