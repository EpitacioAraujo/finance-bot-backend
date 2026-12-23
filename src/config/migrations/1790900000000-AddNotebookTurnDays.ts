import { MigrationInterface, QueryRunner } from 'typeorm';

/** Em que dia os planos viram. Vazio = todo dia 1º. */
export class AddNotebookTurnDays1790900000000 implements MigrationInterface {
  name = 'AddNotebookTurnDays1790900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "notebooks" ADD "turn_days" jsonb NOT NULL DEFAULT '[]'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "notebooks" DROP COLUMN "turn_days"`);
  }
}
