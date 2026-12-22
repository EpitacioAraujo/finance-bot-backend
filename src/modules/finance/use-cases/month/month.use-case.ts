import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TransactionType } from '@/modules/finance/entities/transaction.entity';
import { PaymentMethodKind } from '@/modules/finance/entities/payment-method.entity';
import { NotebookEntity } from '@/modules/finance/entities/notebook.entity';
import {
  BillListService,
  BillView,
} from '@/modules/finance/services/bill-list/bill-list.service';
import {
  TrancheDueListService,
  TrancheDueView,
} from '@/modules/finance/services/tranche-due-list/tranche-due-list.service';
import { PaymentMethodListService } from '@/modules/finance/services/payment-method-list/payment-method-list.service';
import { cycleOf } from '@/modules/finance/services/cycle-resolve/cycle-resolve.service';
import { ConsolidatedListUseCase } from '@/modules/finance/use-cases/consolidated-list/consolidated-list.use-case';
import { dateAt, isoToday, parseIso } from '@/shared/date';

/** O que a tela precisa para editar, encerrar ou excluir a conta da linha. */
export interface BillInfo {
  /** Conta única não se encerra, só se exclui. */
  recurring: boolean;
  /** O dia que vale no mês da linha. Null quando não é mensal. */
  dueDay: number | null;
  /** '2027-01'. Null = sem fim. */
  lastMonth: string | null;
  payments: { count: number; total: number };
}

/** Linha dentro do cartão. Sem status: quem quita é a fatura. */
export interface CardItem {
  key: string;
  description: string;
  date: string;
  amount: number;
  /** `recurring`: conta recorrente no cartão, cobrada ou só prevista. */
  kind: 'purchase' | 'recurring';
  /** '8/10' em parcela. */
  tranche: string | null;
  /** Só em parcela: o valor da compra inteira, que é o que se edita. */
  purchaseAmount: number | null;
  transactionId: string | null;
  billId: string | null;
  /** A recorrência por trás, prevista ou cobrada. Null em compra e em fatura paga. */
  bill: BillInfo | null;
}

export interface CardGroup {
  paymentMethod: { id: string; description: string };
  /** Null = fatura que ainda não existe no banco (só previsão, ou nada). */
  cycleId: string | null;
  startDate: string;
  endDate: string;
  dueDate: string;
  /** `paid` = o Pagar fechou o ciclo; `closed` = janela passou, falta pagar. */
  status: 'open' | 'closed' | 'paid';
  total: number;
  items: CardItem[];
}

export interface MonthLine {
  key: string;
  description: string;
  date: string;
  amount: number;
  type: TransactionType;
  status: 'paid' | 'pending';
  billId: string | null;
  transactionId: string | null;
  paymentMethod: string;
  /** '8/10' em parcela. */
  tranche: string | null;
  /** Só em parcela: o valor da compra inteira, que é o que se edita. */
  purchaseAmount: number | null;
  /** Só nas contas pagas. */
  paidDate: string | null;
  /** Null no avulso. */
  bill: BillInfo | null;
}

export interface MonthTotals {
  income: number;
  expense: number;
  balance: number;
  /** Saldo de cada seção da lista: receita entra positiva, despesa negativa. */
  breakdown: { bills: number; cards: number; entries: number };
}

export interface MonthOutput {
  /** Um por cartão de crédito ativo: a fatura do ciclo que abre no mês. */
  cards: CardGroup[];
  /** Contas a pagar e a receber fora do cartão: pendentes primeiro. */
  bills: MonthLine[];
  /** Lançamentos avulsos fora do cartão (pix, débito, dinheiro). */
  entries: MonthLine[];
  /** Formas ativas: as opções dos formulários de conta e lançamento. */
  paymentMethods: {
    id: string;
    description: string;
    kind: PaymentMethodKind;
    /** Com ele a tela diz em que fatura um gasto novo caiu. Só no crédito. */
    closingDay: number | null;
  }[];
  totals: {
    /** Conta pendente pelo previsto; cartão pela fatura mostrada. */
    planned: MonthTotals;
    /** Só o que já entrou ou saiu: o cartão conta quando a fatura é paga. */
    actual: MonthTotals;
  };
}

/**
 * A tela do mês como uma lista: cartões, depois contas, depois avulsos. No
 * cartão vale o ciclo que **abre** no mês (fechamento dia 10: dezembro é
 * 10/12 a 09/01, que vence em janeiro) — sempre essa regra, também no mês
 * atual. O total que aparece no grupo é o que entra no balanço.
 *
 * Tranche com `billId` fora do cartão é o pagamento de uma conta: a conta já
 * mostra o valor, então a tranche não vira avulso (somaria duas vezes). No
 * cartão é o contrário — a tranche é a cobrança, e a previsão sai.
 */
@Injectable()
export class MonthUseCase {
  constructor(
    private readonly trancheDueList: TrancheDueListService,
    private readonly billList: BillListService,
    private readonly consolidatedList: ConsolidatedListUseCase,
    private readonly paymentMethodList: PaymentMethodListService,
    @InjectRepository(NotebookEntity)
    private readonly notebooks: Repository<NotebookEntity>,
  ) {}

  async exec({
    notebookId,
    from,
    to,
  }: {
    notebookId: string;
    from: string;
    to: string;
  }): Promise<MonthOutput> {
    const [tranches, bills, invoices, methods, notebook] = await Promise.all([
      this.trancheDueList.exec({ notebookId, from, to }),
      this.billList.exec({ notebookId, from, to }),
      this.consolidatedList.exec({ notebookId, from, to, basis: 'cycle' }),
      this.paymentMethodList.exec({ notebookId }),
      this.notebooks.findOne({ where: { id: notebookId } }),
    ]);
    const today = isoToday(notebook?.timezone ?? 'America/Sao_Paulo');

    const byDate = (a: { date: string }, b: { date: string }): number =>
      a.date.localeCompare(b.date);
    // Em centavos: somar decimal em float deixa saldo de -1068.2999999.
    const sum = (amounts: number[]): number =>
      amounts.reduce((acc, amount) => acc + Math.round(amount * 100), 0) / 100;
    const signed = (line: MonthLine): number =>
      line.type === TransactionType.Income ? line.amount : -line.amount;
    const paid = (lines: MonthLine[]): MonthLine[] =>
      lines.filter((line) => line.status === 'paid');

    const billInfo = (
      bill: Pick<BillView, 'frequency' | 'dueDay' | 'lastMonth' | 'payments'>,
    ): BillInfo => ({
      recurring: bill.frequency !== 'none',
      dueDay: bill.dueDay,
      lastMonth: bill.lastMonth,
      payments: bill.payments,
    });

    const fromBill = (bill: BillView): MonthLine => ({
      key: `${bill.id}-${bill.occurrenceDate}`,
      description: bill.description,
      date: bill.occurrenceDate,
      amount: bill.paidAmount ?? bill.predictedAmount,
      type: bill.type,
      status: bill.paid ? 'paid' : 'pending',
      billId: bill.id,
      transactionId: bill.paidTransactionId,
      paymentMethod: bill.paymentMethod.description,
      tranche: null,
      purchaseAmount: null,
      paidDate: bill.paidDate,
      bill: billInfo(bill),
    });

    const fromTranche = (tranche: TrancheDueView): MonthLine => ({
      key: tranche.id,
      description: tranche.description,
      date: tranche.purchaseDate,
      amount: tranche.amount,
      type: tranche.type,
      status: 'paid',
      billId: null,
      transactionId: tranche.transactionId,
      paymentMethod: tranche.paymentMethod.description,
      tranche: tranche.tranche,
      purchaseAmount: tranche.tranche ? tranche.purchaseAmount : null,
      paidDate: null,
      bill: null,
    });

    const cards: CardGroup[] = methods.flatMap((method) => {
      const start = parseIso(from);
      const window =
        method.closingDay !== null &&
        cycleOf(
          method,
          dateAt(start.getUTCFullYear(), start.getUTCMonth(), method.closingDay),
        );
      if (!window) return [];
      const invoice = invoices.find((view) => view.paymentMethod.id === method.id);

      const items: CardItem[] = [
        ...tranches
          .filter((tranche) => tranche.cycleId && tranche.paymentMethod.id === method.id)
          .map((tranche): CardItem => {
            const charged =
              tranche.billId &&
              invoice?.items.find((line) => line.billId === tranche.billId);
            return {
              key: tranche.id,
              description: tranche.description,
              date: tranche.purchaseDate,
              amount: tranche.amount,
              kind: tranche.billId ? 'recurring' : 'purchase',
              tranche: tranche.tranche,
              purchaseAmount: tranche.tranche ? tranche.purchaseAmount : null,
              transactionId: tranche.transactionId,
              billId: tranche.billId,
              bill: charged ? billInfo(charged) : null,
            };
          }),
        // A conta já cobrada está acima como tranche; aqui só a prevista.
        ...(invoice?.items ?? [])
          .filter((line) => line.status === 'pending')
          .map(
            (line): CardItem => ({
              key: line.key,
              description: line.description,
              date: line.date,
              amount: line.amount,
              kind: 'recurring',
              tranche: null,
              purchaseAmount: null,
              transactionId: null,
              billId: line.billId,
              bill: billInfo(line),
            }),
          ),
      ].sort(byDate);

      return [
        {
          paymentMethod: { id: method.id, description: method.description },
          cycleId: invoice?.cycleId ?? null,
          startDate: window.startDate,
          endDate: window.endDate,
          dueDate: window.dueDate,
          status: invoice?.closedAt
            ? 'paid'
            : window.endDate < today
              ? 'closed'
              : 'open',
          total: sum(items.map((item) => item.amount)),
          items,
        },
      ];
    });

    // Pendentes primeiro: é o que pede ação. Dentro de cada parte, por data.
    const billLines = bills.items
      .filter((bill) => bill.paymentMethod.kind !== 'credit')
      .map(fromBill)
      .sort((a, b) =>
        a.status === b.status ? byDate(a, b) : a.status === 'pending' ? -1 : 1,
      );

    const entries = tranches
      .filter((tranche) => !tranche.cycleId && !tranche.billId)
      .map(fromTranche)
      .sort(byDate);

    const totals = (
      billPart: MonthLine[],
      cardPart: CardGroup[],
    ): MonthTotals => {
      const lines = [...billPart, ...entries];
      const income = sum(
        lines.filter((line) => line.type === TransactionType.Income).map((line) => line.amount),
      );
      const expense = sum([
        ...lines.filter((line) => line.type === TransactionType.Expense).map((line) => line.amount),
        ...cardPart.map((card) => card.total),
      ]);
      return {
        income,
        expense,
        balance: sum([income, -expense]),
        breakdown: {
          bills: sum(billPart.map(signed)),
          cards: -sum(cardPart.map((card) => card.total)),
          entries: sum(entries.map(signed)),
        },
      };
    };

    return {
      cards,
      bills: billLines,
      entries,
      paymentMethods: methods.map((method) => ({
        id: method.id,
        description: method.description,
        kind: method.kind,
        closingDay: method.closingDay,
      })),
      totals: {
        planned: totals(billLines, cards),
        actual: totals(
          paid(billLines),
          cards.filter((card) => card.status === 'paid'),
        ),
      },
    };
  }
}
