import { MigrationInterface, QueryRunner } from 'typeorm';

/** Desde quando a recorrente vale. Null = do mês do cadastro (as antigas). */
export class AddBillFirstDate1791000000000 implements MigrationInterface {
  name = 'AddBillFirstDate1791000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "bills" ADD "first_date" date`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "bills" DROP COLUMN "first_date"`);
  }
}
