import { MigrationInterface, QueryRunner } from 'typeorm';

/** Papel no painel admin. Todo mundo que existe hoje começa como `user`. */
export class AddUserRole1790600000000 implements MigrationInterface {
  name = 'AddUserRole1790600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ADD "role" character varying(10) NOT NULL DEFAULT 'user'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "role"`);
  }
}
