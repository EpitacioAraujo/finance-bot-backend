import { MigrationInterface, QueryRunner } from 'typeorm';

/** Dias que a conta mensal já teve. Vazio = sempre foi o `due_day` atual. */
export class AddBillPreviousDueDays1790800000000 implements MigrationInterface {
  name = 'AddBillPreviousDueDays1790800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "bills" ADD "previous_due_days" jsonb NOT NULL DEFAULT '[]'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "bills" DROP COLUMN "previous_due_days"`);
  }
}
