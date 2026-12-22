import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { BillEntity } from '@/modules/finance/entities/bill.entity';
import {
  TransactionEntity,
  TransactionType,
} from '@/modules/finance/entities/transaction.entity';
import { PaymentMethodKind } from '@/modules/finance/entities/payment-method.entity';
import { dateAt, monthKey, parseIso } from '@/shared/date';

export interface BillView {
  id: string;
  description: string;
  type: TransactionType;
  predictedAmount: number;
  occurrenceDate: string;
  frequency: string;
  /** O dia que vale no mês da ocorrência. Null quando não é mensal. */
  dueDay: number | null;
  /** '2027-01': último mês da recorrente. Null = sem fim. */
  lastMonth: string | null;
  /** Todos os pagamentos da conta, de qualquer mês: excluir apaga junto. */
  payments: { count: number; total: number };
  paid: boolean;
  paidTransactionId: string | null;
  paidAmount: number | null;
  /** Data do pagamento — a da transação, não a do vencimento. */
  paidDate: string | null;
  /** `kind` é o que diz se esta conta compõe uma fatura em vez de ser linha própria. */
  paymentMethod: { id: string; description: string; kind: PaymentMethodKind };
  tag: { id: string; description: string } | null;
  notes: string | null;
}

export interface BillSummary {
  /** Soma do previsto de todas as ocorrências da janela. */
  totalPredicted: number;
  /** Soma do que foi realmente pago — valor da transação, não o previsto. */
  totalPaid: number;
  /** Soma do previsto das ocorrências ainda em aberto. */
  totalPending: number;
}

export interface BillListResult {
  items: BillView[];
  /** Cobre a janela inteira; o filtro de status só corta `items`. */
  summary: BillSummary;
}

export interface BillListInput {
  notebookId: string;
  from: string;
  to: string;
  status?: 'paid' | 'pending';
  /** Omitido, lista a pagar e a receber juntas. */
  type?: TransactionType;
}

/** O dia da mensal em `month` ('2027-01'): trocar o dia não mexe no passado. */
export const dueDayIn = (
  bill: Pick<BillEntity, 'dueDay' | 'previousDueDays'>,
  month: string,
): number =>
  bill.previousDueDays.find((previous) => month <= previous.until)?.day ?? bill.dueDay ?? 1;

/**
 * Expande as ocorrências da janela a partir de frequency + dueDay/dueDate.
 * Nenhuma linha é criada no banco — não existe job mensal gerando previsão.
 */
export const occurrencesIn = (bill: BillEntity, from: string, to: string): string[] => {
  if (bill.frequency === 'none') {
    return bill.dueDate && bill.dueDate >= from && bill.dueDate <= to
      ? [bill.dueDate]
      : [];
  }

  const dates: string[] = [];

  // A conta recorrente vale do mês em que foi cadastrada em diante: antes disso
  // ela não existia, e gerar ocorrência para trás inventaria dívida vencida.
  const createdMonth = `${bill.createdAt.toISOString().slice(0, 7)}-01`;
  const start = from > createdMonth ? from : createdMonth;
  if (start > to) return dates;

  // Cada ocorrência sai de (ano, mês, dia), nunca de somar mês sobre a anterior:
  // caminhar a partir do resultado clampado faria dia 31 virar 28 para sempre.
  if (bill.frequency === 'monthly') {
    const first = parseIso(start);
    const year = first.getUTCFullYear();
    for (let month = first.getUTCMonth(); ; month++) {
      const day = dueDayIn(bill, monthKey(dateAt(year, month, 1)));
      const date = dateAt(year, month, day);
      if (date > to) return dates;
      if (date >= start) dates.push(date);
    }
  }

  const anchor = parseIso(bill.dueDate as string);
  const month = anchor.getUTCMonth();
  const day = anchor.getUTCDate();
  for (let year = parseIso(start).getUTCFullYear(); ; year++) {
    const date = dateAt(year, month, day);
    if (date > to) return dates;
    if (date >= start) dates.push(date);
  }
};

@Injectable()
export class BillListService {
  constructor(
    @InjectRepository(BillEntity)
    private readonly bills: Repository<BillEntity>,
    @InjectRepository(TransactionEntity)
    private readonly transactions: Repository<TransactionEntity>,
  ) {}

  async exec({ notebookId, from, to, status, type }: BillListInput): Promise<BillListResult> {
    const bills = await this.bills.find({
      where: { notebookId, active: true, ...(type && { type }) },
      relations: { paymentMethod: true, tag: true },
    });
    if (bills.length === 0) {
      return {
        items: [],
        summary: { totalPredicted: 0, totalPaid: 0, totalPending: 0 },
      };
    }

    // O pagamento diz qual ocorrência quitou (`billOccurrenceDate`), então não
    // há palpite por proximidade: quem pagou setembro não paga outubro junto.
    const payments = await this.transactions.find({
      where: { notebookId, billId: In(bills.map((bill) => bill.id)) },
    });

    const views: BillView[] = [];
    for (const bill of bills) {
      const occurrences = occurrencesIn(bill, from, to);
      const candidates = payments.filter(
        (payment) => payment.billId === bill.id,
      );
      const total =
        candidates.reduce((acc, payment) => acc + Math.round(payment.amount * 100), 0) / 100;

      for (const occurrenceDate of occurrences) {
        const match = candidates.find(
          (payment) =>
            payment.billOccurrenceDate === occurrenceDate ||
            // Mensal quita o mês: o dia pode ter mudado depois do pagamento.
            (bill.frequency === 'monthly' &&
              payment.billOccurrenceDate?.slice(0, 7) === monthKey(occurrenceDate)),
        );
        // Encerrada: some depois do último mês, menos onde já houve pagamento.
        if (!match && bill.lastMonth && monthKey(occurrenceDate) > bill.lastMonth) continue;

        views.push({
          id: bill.id,
          description: bill.description,
          type: bill.type,
          predictedAmount: bill.predictedAmount,
          occurrenceDate,
          frequency: bill.frequency,
          dueDay:
            bill.frequency === 'monthly' ? dueDayIn(bill, monthKey(occurrenceDate)) : null,
          lastMonth: bill.lastMonth,
          payments: { count: candidates.length, total },
          paid: Boolean(match),
          paidTransactionId: match?.id ?? null,
          paidAmount: match?.amount ?? null,
          paidDate: match?.date ?? null,
          paymentMethod: {
            id: bill.paymentMethodId,
            description: bill.paymentMethod?.description ?? '',
            kind: bill.paymentMethod?.kind as PaymentMethodKind,
          },
          tag: bill.tag
            ? { id: bill.tag.id, description: bill.tag.description }
            : null,
          notes: bill.notes,
        });
      }
    }

    const ordered = views.sort((a, b) =>
      a.occurrenceDate.localeCompare(b.occurrenceDate),
    );

    const summary = ordered.reduce(
      (acc, view) => ({
        totalPredicted: acc.totalPredicted + view.predictedAmount,
        totalPaid: acc.totalPaid + (view.paidAmount ?? 0),
        totalPending:
          acc.totalPending + (view.paid ? 0 : view.predictedAmount),
      }),
      { totalPredicted: 0, totalPaid: 0, totalPending: 0 },
    );

    return {
      items: status
        ? ordered.filter((view) => view.paid === (status === 'paid'))
        : ordered,
      summary,
    };
  }
}
