import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, In } from 'typeorm';
import { BillEntity } from '@/modules/finance/entities/bill.entity';
import { TransactionEntity } from '@/modules/finance/entities/transaction.entity';
import { TransactionTrancheEntity } from '@/modules/finance/entities/transaction-tranche.entity';
import { NotFoundError } from '@/shared/errors';

/**
 * Excluir é para cadastro errado: some de todos os meses e leva os pagamentos
 * junto. Sem isso eles ficariam no banco sem aparecer na tela nem no balanço.
 * Para parar de valer sem perder o passado, o caminho é o `lastMonth`.
 */
@Injectable()
export class BillDeleteService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async exec({ notebookId, id }: { notebookId: string; id: string }): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const result = await manager.softDelete(BillEntity, { id, notebookId });
      if (!result.affected) throw new NotFoundError('Conta não encontrada');

      const payments = await manager.find(TransactionEntity, {
        where: { notebookId, billId: id },
        select: { id: true },
      });
      const ids = payments.map((payment) => payment.id);
      // A fatura soma pela tranche, então ela sai junto da transação.
      await manager.softDelete(TransactionTrancheEntity, { transactionId: In(ids) });
      await manager.softDelete(TransactionEntity, { id: In(ids) });
    });
  }
}
