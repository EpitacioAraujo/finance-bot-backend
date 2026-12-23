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
import { cycleDueIn } from '@/modules/finance/services/cycle-resolve/cycle-resolve.service';
import {
  ConsolidatedListUseCase,
} from '@/modules/finance/use-cases/consolidated-list/consolidated-list.use-case';
import { planOf, PlanWindow, planWindow, TurnDays } from '@/modules/finance/plan';
import { addDays, addMonths, isoDay, isoToday } from '@/shared/date';
import { NotFoundError } from '@/shared/errors';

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
  /** Só na fatura paga. */
  paidDate: string | null;
  total: number;
  /** O que o banco já lançou na fatura: `total` menos o que ainda vai cair. Paga, é o `total`. */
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
  /** Null no avulso. */
  bill: BillInfo | null;
}

/** Receita entra positiva, despesa negativa: `balance` é a soma das outras. */
export interface MonthTotals {
  income: number;
  /** Contas a pagar, sem as faturas. */
  bills: number;
  /** As faturas: a soma de `cards`. */
  invoices: number;
  /** Gastos avulsos. */
  entries: number;
  balance: number;
}

export interface MonthOutput {
  plan: PlanWindow & {
    /** O plano em que hoje cai: '2027-01'. */
    current: string;
    /** Para a tela dizer em que plano um gasto novo caiu. */
    turnDays: TurnDays;
  };
  /** O que ficou sem pagar no plano anterior. Só no plano atual; senão, 0. */
  previousPending: number;
  /** Um por cartão de crédito ativo: a fatura que vence no mês do plano. */
  cards: CardGroup[];
  /** Contas fora do cartão que vencem no mês do plano: pendentes primeiro. */
  bills: MonthLine[];
  /** Avulsos fora do cartão (pix, débito, dinheiro), de uma virada à outra. */
  entries: MonthLine[];
  /** Formas ativas: as opções dos formulários de conta e lançamento. */
  paymentMethods: {
    id: string;
    description: string;
    kind: PaymentMethodKind;
    /** Com os dois a tela diz em que fatura um gasto novo caiu. Só no crédito. */
    closingDay: number | null;
    dueDay: number | null;
  }[];
  totals: {
    /** Tudo do plano, com a conta pendente pelo previsto. */
    planned: MonthTotals;
    /** O que já entrou, saiu ou caiu no cartão, mesmo com a fatura aberta. */
    actual: MonthTotals;
    /** Saldo de cada seção da lista. */
    sections: { cards: number; bills: number; entries: number };
  };
}

/**
 * O plano do mês: o que o salário de janeiro vai pagar. Conta e fatura entram
 * pelo mês em que **vencem**; o avulso fora do cartão, pela virada — com ela no
 * dia 15, o pix de 23/12 já desconta de janeiro.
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
    month,
  }: {
    notebookId: string;
    /** '2027-01'. Omitido, o plano atual. */
    month?: string;
  }): Promise<MonthOutput> {
    const notebook = await this.notebooks.findOne({ where: { id: notebookId } });
    if (!notebook) throw new NotFoundError('Caderno não encontrado');
    const { timezone, turnDays } = notebook;
    const today = isoToday(timezone);
    const current = planOf(turnDays, today);
    const plan = planWindow(turnDays, month ?? current);

    const from = `${plan.month}-01`;
    const due = { from, to: addDays(addMonths(from, 1), -1) };
    const previous = { from: addMonths(from, -1), to: addDays(from, -1) };
    const isCurrent = plan.month === current;

    const [tranches, bills, invoices, methods, oldBills, oldInvoices] = await Promise.all([
      this.trancheDueList.exec({
        notebookId,
        invoices: due,
        others: { from: plan.startDate, to: plan.endDate },
      }),
      this.billList.exec({ notebookId, ...due }),
      this.consolidatedList.exec({ notebookId, ...due }),
      this.paymentMethodList.exec({ notebookId, activeOnly: false }),
      isCurrent
        ? this.billList.exec({ notebookId, ...previous, status: 'pending' })
        : { items: [] },
      isCurrent ? this.consolidatedList.exec({ notebookId, ...previous }) : [],
    ]);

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
      const invoice = invoices.find((view) => view.paymentMethod.id === method.id);
      // Cartão desativado some, mas a fatura que ainda vence nele não.
      if (!method.active && !invoice) return [];
      const window = cycleDueIn(method, plan.month);
      if (!window) return [];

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
      const total = sum(items.map((item) => item.amount));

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
          paidDate: invoice?.closedAt ? isoDay(invoice.closedAt, timezone) : null,
          total,
          // Pela data, e não pelo registro: recorrência não avisa quando cai.
          charged: invoice?.closedAt
            ? total
            : window.startDate > today
              ? 0
              : sum(items.filter((item) => item.date <= today).map((item) => item.amount)),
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

    const totals = (billPart: MonthLine[], invoiceAmounts: number[]): MonthTotals => {
      const lines = [...billPart, ...entries];
      const spent = (part: MonthLine[]): number =>
        -sum(part.filter((line) => line.type === TransactionType.Expense).map((line) => line.amount));
      const parts = {
        income: sum(
          lines.filter((line) => line.type === TransactionType.Income).map((line) => line.amount),
        ),
        bills: spent(billPart),
        invoices: -sum(invoiceAmounts),
        entries: spent(entries),
      };
      return { ...parts, balance: sum(Object.values(parts)) };
    };

    return {
      plan: { ...plan, current, turnDays },
      previousPending:
        oldBills.items.filter((bill) => bill.paymentMethod.kind !== 'credit').length +
        oldInvoices.filter((view) => !view.closedAt).length,
      cards,
      bills: billLines,
      entries,
      paymentMethods: methods.filter((method) => method.active).map((method) => ({
        id: method.id,
        description: method.description,
        kind: method.kind,
        closingDay: method.closingDay,
        dueDay: method.dueDay,
      })),
      totals: {
        planned: totals(
          billLines,
          cards.map((card) => card.total),
        ),
        actual: totals(
          paid(billLines),
          cards.map((card) => card.charged),
        ),
        sections: {
          cards: -sum(cards.map((card) => card.total)),
          bills: sum(billLines.map(signed)),
          entries: sum(entries.map(signed)),
        },
      },
    };
  }
}
