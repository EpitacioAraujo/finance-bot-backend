import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BillEntity } from '@/modules/finance/entities/bill.entity';
import { NotebookEntity } from '@/modules/finance/entities/notebook.entity';
import { BillListService } from '@/modules/finance/services/bill-list/bill-list.service';
import {
  TransactionCreateUseCase,
  TransactionCreateUseCaseOutput,
} from '@/modules/finance/use-cases/transaction-create/transaction-create.use-case';
import { ConflictError, NotFoundError } from '@/shared/errors';
import { addDays, isoToday, parseIso } from '@/shared/date';

export interface BillPayInput {
  notebookId: string;
  billId: string;
  amount?: number;
  date?: string;
  /** Qual vencimento está sendo pago; a tela sabe, o WhatsApp não. */
  occurrenceDate?: string;
  /** De onde saiu o dinheiro. Omitido, usa a forma de pagamento da conta. */
  paymentMethod?: string;
}

/**
 * Não existe "marcar conta como paga". Uma conta está paga porque existe uma
 * transação apontando para ela — um estado, não dois.
 */
@Injectable()
export class BillPayUseCase {
  constructor(
    @InjectRepository(BillEntity)
    private readonly bills: Repository<BillEntity>,
    @InjectRepository(NotebookEntity)
    private readonly notebooks: Repository<NotebookEntity>,
    private readonly billList: BillListService,
    private readonly transactionCreate: TransactionCreateUseCase,
  ) {}

  async exec(input: BillPayInput): Promise<TransactionCreateUseCaseOutput> {
    const notebook = await this.notebooks.findOne({
      where: { id: input.notebookId },
    });
    if (!notebook) throw new NotFoundError('Caderno não encontrado');

    const bill = await this.bills.findOne({
      where: { id: input.billId, notebookId: input.notebookId },
    });
    if (!bill) throw new NotFoundError('Conta não encontrada');

    const date = input.date ?? isoToday(notebook.timezone);

    // A tela diz qual ocorrência está pagando. Pelo WhatsApp não vem nada, e aí
    // vale a ocorrência mais próxima da data do pagamento.
    const window = input.occurrenceDate
      ? { from: input.occurrenceDate, to: input.occurrenceDate }
      : { from: addDays(date, -20), to: addDays(date, 20) };

    const nearby = await this.billList.exec({ notebookId: input.notebookId, ...window });
    const candidates = nearby.items.filter((view) => view.id === bill.id);

    const occurrence = input.occurrenceDate
      ? candidates[0]
      : candidates.sort(
          (a, b) =>
            Math.abs(parseIso(a.occurrenceDate).getTime() - parseIso(date).getTime()) -
            Math.abs(parseIso(b.occurrenceDate).getTime() - parseIso(date).getTime()),
        )[0];

    if (input.occurrenceDate && !occurrence) {
      throw new NotFoundError(
        `"${bill.description}" não vence em ${input.occurrenceDate}`,
      );
    }

    if (occurrence?.paid) {
      throw new ConflictError(
        `"${bill.description}" de ${occurrence.occurrenceDate} já está paga`,
      );
    }

    return this.transactionCreate.exec({
      notebookId: input.notebookId,
      description: bill.description,
      amount: input.amount ?? bill.predictedAmount,
      type: bill.type,
      date,
      // A conta já tem os ids; só o override do agente vem como texto.
      ...(input.paymentMethod
        ? { paymentMethod: input.paymentMethod }
        : { paymentMethodId: bill.paymentMethodId }),
      tagIds: bill.tagId ? [bill.tagId] : [],
      billId: bill.id,
      billOccurrenceDate: occurrence?.occurrenceDate ?? null,
    });
  }
}
