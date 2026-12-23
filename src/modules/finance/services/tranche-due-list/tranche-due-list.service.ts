import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, IsNull, Repository } from 'typeorm';
import { TransactionTrancheEntity } from '@/modules/finance/entities/transaction-tranche.entity';
import { TransactionType } from '@/modules/finance/entities/transaction.entity';

export interface TrancheDueView {
  id: string;
  transactionId: string;
  /** Preenchido quando a compra é o pagamento de uma conta. */
  billId: string | null;
  description: string;
  /** Valor da tranche, não da compra. */
  amount: number;
  /** Valor da compra inteira. */
  purchaseAmount: number;
  type: TransactionType;
  purchaseDate: string;
  /** '1/10'; nulo quando a compra tem uma tranche só. */
  tranche: string | null;
  paymentMethod: { id: string; description: string };
  /** Só crédito: a fatura em que a tranche caiu. */
  cycleId: string | null;
  paidAt: Date | null;
}

interface Window {
  from: string;
  to: string;
}

/**
 * São duas janelas porque o plano junta coisas de datas diferentes: no cartão
 * vale o vencimento da fatura; sem ciclo (pix, débito…), o da própria tranche.
 */
@Injectable()
export class TrancheDueListService {
  constructor(
    @InjectRepository(TransactionTrancheEntity)
    private readonly tranches: Repository<TransactionTrancheEntity>,
  ) {}

  async exec({
    notebookId,
    invoices,
    others,
  }: {
    notebookId: string;
    /** Faturas que vencem aqui. */
    invoices: Window;
    /** Tranches fora do cartão que vencem aqui. */
    others: Window;
  }): Promise<TrancheDueView[]> {
    const transaction = { notebookId };

    const items = await this.tranches.find({
      // Lista de `where` é OR no TypeORM.
      where: [
        { cycle: { dueDate: Between(invoices.from, invoices.to) }, transaction },
        { cycleId: IsNull(), dueDate: Between(others.from, others.to), transaction },
      ],
      // As tranches irmãs vêm junto só para dizer o "de quantas" do 1/10.
      relations: { transaction: { paymentMethod: true, tranches: true } },
    });

    return items.map((item) => {
      // Carregada pelas `relations` acima.
      const t = item.transaction!;
      const count = t.tranches!.length;
      return {
        id: item.id,
        transactionId: t.id,
        billId: t.billId,
        description: t.description,
        amount: item.amount,
        purchaseAmount: t.amount,
        type: t.type,
        purchaseDate: t.date,
        tranche: count > 1 ? `${item.number}/${count}` : null,
        paymentMethod: { id: t.paymentMethodId, description: t.paymentMethod!.description },
        cycleId: item.cycleId,
        paidAt: item.paidAt,
      };
    });
  }
}
