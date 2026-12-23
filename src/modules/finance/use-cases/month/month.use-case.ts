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
import {
  ConsolidatedListUseCase,
  ConsolidatedView,
} from '@/modules/finance/use-cases/consolidated-list/consolidated-list.use-case';
import { dateAt, isoDay, isoToday, parseIso } from '@/shared/date';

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
  /** O que o banco já lançou na fatura: `total` menos o que ainda vai cair. */
  charged: number;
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
  /** Null no avulso e na fatura. */
  bill: BillInfo | null;
  /** Só na linha da fatura: o que identifica qual pagar, e a janela dela. */
  invoice: { paymentMethodId: string; startDate: string; endDate: string } | null;
}

/** Receita entra positiva, despesa negativa: `balance` é a soma das outras. */
export interface MonthTotals {
  income: number;
  /** Contas a pagar, sem as faturas. */
  bills: number;
  /** Faturas que vencem no mês. */
  invoices: number;
  /** Gastos avulsos. */
  entries: number;
  balance: number;
}

export interface MonthOutput {
  /** Um por cartão de crédito ativo: a fatura do ciclo que abre no mês. */
  cards: CardGroup[];
  /** Contas fora do cartão e as faturas que vencem no mês: pendentes primeiro. */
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
    /** Tudo do mês, com a conta pendente pelo previsto. */
    planned: MonthTotals;
    /** Só o que já entrou ou saiu. */
    actual: MonthTotals;
    /** Saldo de cada seção da lista. `cards` não entra no balanço. */
    sections: { cards: number; bills: number; entries: number };
  };
}

/**
 * A tela do mês como uma lista: cartões, depois contas, depois avulsos. No
 * cartão vale o ciclo que **abre** no mês (fechamento dia 10: dezembro é
 * 10/12 a 09/01, que vence em janeiro) — sempre essa regra, também no mês
 * atual. Esse grupo é para acompanhar o gasto e **não** entra no balanço: o que
 * pesa no mês é a fatura que vence nele, que aparece entre as contas.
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
    const [tranches, bills, invoices, due, methods, notebook] = await Promise.all([
      this.trancheDueList.exec({ notebookId, from, to }),
      this.billList.exec({ notebookId, from, to }),
      this.consolidatedList.exec({ notebookId, from, to, basis: 'cycle' }),
      this.consolidatedList.exec({ notebookId, from, to, basis: 'due' }),
      this.paymentMethodList.exec({ notebookId }),
      this.notebooks.findOne({ where: { id: notebookId } }),
    ]);
    const timezone = notebook?.timezone ?? 'America/Sao_Paulo';
    const today = isoToday(timezone);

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
      invoice: null,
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
      invoice: null,
    });

    const fromInvoice = (view: ConsolidatedView): MonthLine => ({
      key: `invoice-${view.paymentMethod.id}-${view.referenceMonth}`,
      description: `Fatura ${view.paymentMethod.description}`,
      date: view.dueDate,
      amount: sum([view.total]),
      type: TransactionType.Expense,
      status: view.closedAt ? 'paid' : 'pending',
      billId: null,
      transactionId: null,
      paymentMethod: view.paymentMethod.description,
      tranche: null,
      purchaseAmount: null,
      paidDate: view.closedAt ? isoDay(view.closedAt, timezone) : null,
      bill: null,
      invoice: {
        paymentMethodId: view.paymentMethod.id,
        startDate: view.startDate,
        endDate: view.endDate,
      },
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
          // Pela data, e não pelo registro: recorrência não avisa quando cai.
          charged:
            window.startDate > today
              ? 0
              : sum(items.filter((item) => item.date <= today).map((item) => item.amount)),
          items,
        },
      ];
    });

    // Pendentes primeiro: é o que pede ação. Dentro de cada parte, por data.
    const billLines = [
      ...bills.items.filter((bill) => bill.paymentMethod.kind !== 'credit').map(fromBill),
      ...due.map(fromInvoice),
    ]
      .sort((a, b) =>
        a.status === b.status ? byDate(a, b) : a.status === 'pending' ? -1 : 1,
      );

    const entries = tranches
      .filter((tranche) => !tranche.cycleId && !tranche.billId)
      .map(fromTranche)
      .sort(byDate);

    const totals = (billPart: MonthLine[]): MonthTotals => {
      const lines = [...billPart, ...entries];
      const spent = (part: MonthLine[]): number =>
        -sum(part.filter((line) => line.type === TransactionType.Expense).map((line) => line.amount));
      const parts = {
        income: sum(
          lines.filter((line) => line.type === TransactionType.Income).map((line) => line.amount),
        ),
        bills: spent(billPart.filter((line) => !line.invoice)),
        invoices: spent(billPart.filter((line) => line.invoice)),
        entries: spent(entries),
      };
      return { ...parts, balance: sum(Object.values(parts)) };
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
        planned: totals(billLines),
        actual: totals(paid(billLines)),
        sections: {
          cards: -sum(cards.map((card) => card.total)),
          bills: sum(billLines.map(signed)),
          entries: sum(entries.map(signed)),
        },
      },
    };
  }
}
