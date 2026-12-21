import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Três fronteiras: usuário (login), assinatura (só a tabela) e caderno — que
 * passa a ser o escopo de tudo no finance, no lugar do usuário.
 *
 * ponytail: `notebooks.id = users.id` nos que já existem. ULID não colide entre
 * tabelas, e reusar o id transforma o que seria uma cópia de 4 tabelas em um
 * `RENAME COLUMN` — nenhum dado se move, e o `down` volta sozinho.
 */
export class AddProfiles1790531287562 implements MigrationInterface {
  name = 'AddProfiles1790531287562';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "subscriptions" ("id" character varying(26) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "valid_until" date, CONSTRAINT "PK_a87248d73155605cf782be9ee5e" PRIMARY KEY ("id"))`,
    );

    await queryRunner.query(
      `ALTER TABLE "users" ADD "auth_subject" character varying(64)`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD CONSTRAINT "UQ_e83f7dd44dba1fcd1e20a94b734" UNIQUE ("auth_subject")`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD "subscription_id" character varying(26)`,
    );

    await queryRunner.query(
      `CREATE TABLE "notebooks" ("id" character varying(26) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "name" text NOT NULL, "timezone" character varying(40) NOT NULL DEFAULT 'America/Sao_Paulo', CONSTRAINT "PK_0ad71bac932e1c9761f60f742e2" PRIMARY KEY ("id"))`,
    );
    // Inclusive os inativos: as linhas deles continuam apontando para o id, e a
    // FK abaixo exige que o caderno exista.
    await queryRunner.query(
      `INSERT INTO "notebooks" ("id", "name", "timezone") SELECT "id", 'Principal', "timezone" FROM "users"`,
    );

    await queryRunner.query(
      `CREATE TABLE "notebook_members" ("notebook_id" character varying(26) NOT NULL, "user_id" character varying(26) NOT NULL, "is_default" boolean NOT NULL DEFAULT false, CONSTRAINT "PK_3ca1338b6250fecd7dfc45d5195" PRIMARY KEY ("notebook_id", "user_id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_notebook_members_default" ON "notebook_members" ("user_id") WHERE "is_default"`,
    );
    await queryRunner.query(
      `INSERT INTO "notebook_members" ("notebook_id", "user_id", "is_default") SELECT "id", "id", true FROM "users"`,
    );
    await queryRunner.query(
      `ALTER TABLE "notebook_members" ADD CONSTRAINT "FK_bf53017962d4b1119a34e54a832" FOREIGN KEY ("notebook_id") REFERENCES "notebooks"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );

    // O escopo troca de dono: mesma coluna, outro nome, outra FK.
    await queryRunner.query(
      `ALTER TABLE "payment_methods" DROP CONSTRAINT "FK_d7d7fb15569674aaadcfbc0428c"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_a22270e85de3cdbbec5b9ada3a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "payment_methods" RENAME COLUMN "user_id" TO "notebook_id"`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_payment_methods_notebook_description" ON "payment_methods" ("notebook_id", "description") `,
    );
    await queryRunner.query(
      `ALTER TABLE "payment_methods" ADD CONSTRAINT "FK_598f6bb6ab7a65383bb90f67471" FOREIGN KEY ("notebook_id") REFERENCES "notebooks"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );

    await queryRunner.query(
      `ALTER TABLE "tags" DROP CONSTRAINT "FK_74603743868d1e4f4fc2c0225b6"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_e7173da8cb7e92826a1eb430d5"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tags" RENAME COLUMN "user_id" TO "notebook_id"`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_tags_notebook_description" ON "tags" ("notebook_id", "description") `,
    );
    await queryRunner.query(
      `ALTER TABLE "tags" ADD CONSTRAINT "FK_f89a81974899922009b1bdae7e9" FOREIGN KEY ("notebook_id") REFERENCES "notebooks"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );

    await queryRunner.query(
      `ALTER TABLE "transactions" DROP CONSTRAINT "FK_e9acc6efa76de013e8c1553ed2b"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_fe815e76e6d1e733cebfd0f903"`,
    );
    await queryRunner.query(
      `ALTER TABLE "transactions" RENAME COLUMN "user_id" TO "notebook_id"`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_transactions_notebook_date" ON "transactions" ("notebook_id", "date") `,
    );
    await queryRunner.query(
      `ALTER TABLE "transactions" ADD CONSTRAINT "FK_bcbf44f7b9f0f4b6a0422a0e84f" FOREIGN KEY ("notebook_id") REFERENCES "notebooks"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );

    await queryRunner.query(
      `ALTER TABLE "bills" DROP CONSTRAINT "FK_03e3fcf1580c70bb68aedb999bf"`,
    );
    await queryRunner.query(
      `ALTER TABLE "bills" RENAME COLUMN "user_id" TO "notebook_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "bills" ADD CONSTRAINT "FK_f4869cdf202a88e55e2ced9b477" FOREIGN KEY ("notebook_id") REFERENCES "notebooks"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );

    // Herdado da migration de tranches, que nomeou as FKs à mão: sem isto o
    // `schema:log` acusa diferença para sempre.
    await queryRunner.query(
      `ALTER TABLE "transaction_tranches" DROP CONSTRAINT "FK_ffa9819d782617720cd8d13b109"`,
    );
    await queryRunner.query(
      `ALTER TABLE "transaction_tranches" DROP CONSTRAINT "FK_1c5270963272fe5814eb4f64346"`,
    );
    await queryRunner.query(
      `ALTER TABLE "transaction_tranches" ADD CONSTRAINT "FK_2fcc151af4d265b9254d0222193" FOREIGN KEY ("transaction_id") REFERENCES "transactions"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "transaction_tranches" ADD CONSTRAINT "FK_dd7d753845f9f0b48df9efa3207" FOREIGN KEY ("cycle_id") REFERENCES "payment_method_cycles"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "transaction_tranches" DROP CONSTRAINT "FK_dd7d753845f9f0b48df9efa3207"`,
    );
    await queryRunner.query(
      `ALTER TABLE "transaction_tranches" DROP CONSTRAINT "FK_2fcc151af4d265b9254d0222193"`,
    );
    await queryRunner.query(
      `ALTER TABLE "transaction_tranches" ADD CONSTRAINT "FK_1c5270963272fe5814eb4f64346" FOREIGN KEY ("cycle_id") REFERENCES "payment_method_cycles"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "transaction_tranches" ADD CONSTRAINT "FK_ffa9819d782617720cd8d13b109" FOREIGN KEY ("transaction_id") REFERENCES "transactions"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );

    // Volta a apontar para `users` sem tocar em dado, porque o id é o mesmo.
    await queryRunner.query(
      `ALTER TABLE "bills" DROP CONSTRAINT "FK_f4869cdf202a88e55e2ced9b477"`,
    );
    await queryRunner.query(
      `ALTER TABLE "bills" RENAME COLUMN "notebook_id" TO "user_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "bills" ADD CONSTRAINT "FK_03e3fcf1580c70bb68aedb999bf" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );

    await queryRunner.query(
      `ALTER TABLE "transactions" DROP CONSTRAINT "FK_bcbf44f7b9f0f4b6a0422a0e84f"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_transactions_notebook_date"`,
    );
    await queryRunner.query(
      `ALTER TABLE "transactions" RENAME COLUMN "notebook_id" TO "user_id"`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_fe815e76e6d1e733cebfd0f903" ON "transactions" ("user_id", "date") `,
    );
    await queryRunner.query(
      `ALTER TABLE "transactions" ADD CONSTRAINT "FK_e9acc6efa76de013e8c1553ed2b" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );

    await queryRunner.query(
      `ALTER TABLE "tags" DROP CONSTRAINT "FK_f89a81974899922009b1bdae7e9"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_tags_notebook_description"`);
    await queryRunner.query(
      `ALTER TABLE "tags" RENAME COLUMN "notebook_id" TO "user_id"`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_e7173da8cb7e92826a1eb430d5" ON "tags" ("user_id", "description") `,
    );
    await queryRunner.query(
      `ALTER TABLE "tags" ADD CONSTRAINT "FK_74603743868d1e4f4fc2c0225b6" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );

    await queryRunner.query(
      `ALTER TABLE "payment_methods" DROP CONSTRAINT "FK_598f6bb6ab7a65383bb90f67471"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_payment_methods_notebook_description"`,
    );
    await queryRunner.query(
      `ALTER TABLE "payment_methods" RENAME COLUMN "notebook_id" TO "user_id"`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_a22270e85de3cdbbec5b9ada3a" ON "payment_methods" ("user_id", "description") `,
    );
    await queryRunner.query(
      `ALTER TABLE "payment_methods" ADD CONSTRAINT "FK_d7d7fb15569674aaadcfbc0428c" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );

    await queryRunner.query(
      `ALTER TABLE "notebook_members" DROP CONSTRAINT "FK_bf53017962d4b1119a34e54a832"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_notebook_members_default"`);
    await queryRunner.query(`DROP TABLE "notebook_members"`);
    await queryRunner.query(`DROP TABLE "notebooks"`);

    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "subscription_id"`);
    await queryRunner.query(
      `ALTER TABLE "users" DROP CONSTRAINT "UQ_e83f7dd44dba1fcd1e20a94b734"`,
    );
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "auth_subject"`);

    await queryRunner.query(`DROP TABLE "subscriptions"`);
  }
}
