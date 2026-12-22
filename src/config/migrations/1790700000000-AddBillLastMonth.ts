import { MigrationInterface, QueryRunner } from 'typeorm';

/** Fim da conta recorrente. Null = sem fim, que é como todas valem hoje. */
export class AddBillLastMonth1790700000000 implements MigrationInterface {
  name = 'AddBillLastMonth1790700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "bills" ADD "last_month" character varying(7)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "bills" DROP COLUMN "last_month"`);
  }
}
