// B41 (NT.CATALOG v1.8 API_Spec §6): tìm sản phẩm bỏ dấu tiếng Việt bằng unaccent().
// unaccent là extension `trusted`: chủ database (catalog_user) tự tạo được, không cần superuser (kiểm 02-12-2026 trên
// Postgres Docker 16 và Neon 18). Đặt ở public để test tích hợp (schema riêng, search_path gồm public) dùng chung.
import { MigrationInterface, QueryRunner } from 'typeorm';

export class Unaccent1795500000000 implements MigrationInterface {
  name = 'Unaccent1795500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE EXTENSION IF NOT EXISTS unaccent SCHEMA public`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP EXTENSION IF EXISTS unaccent`);
  }
}
