import { Injectable, Logger } from '@nestjs/common';
import {
  ACTIONS,
  ActionName,
  isActionName,
  validateParams,
} from '@/modules/ai/catalog/actions';
import { AmbiguousError, DomainError, ValidationError } from '@/shared/errors';
import { BillFrequency } from '@/modules/finance/entities/bill.entity';
import { TransactionType } from '@/modules/finance/entities/transaction.entity';

import { PaymentMethodListService } from '@/modules/finance/services/payment-method-list/payment-method-list.service';
import { PaymentMethodCreateService } from '@/modules/finance/services/payment-method-create/payment-method-create.service';
import { TagListService } from '@/modules/finance/services/tag-list/tag-list.service';
import { TagCreateService } from '@/modules/finance/services/tag-create/tag-create.service';
import { TransactionListService } from '@/modules/finance/services/transaction-list/transaction-list.service';
import { TransactionDeleteService } from '@/modules/finance/services/transaction-delete/transaction-delete.service';
import { TrancheListService } from '@/modules/finance/services/tranche-list/tranche-list.service';
import { TranchePayService } from '@/modules/finance/services/tranche-pay/tranche-pay.service';
import { BillListService } from '@/modules/finance/services/bill-list/bill-list.service';
import { BillCreateService } from '@/modules/finance/services/bill-create/bill-create.service';
import { BillUpdateService } from '@/modules/finance/services/bill-update/bill-update.service';
import { PaymentMethodResolveService } from '@/modules/finance/services/payment-method-resolve/payment-method-resolve.service';
import { ReportService } from '@/modules/finance/services/report/report.service';
import { ConsolidatedListUseCase } from '@/modules/finance/use-cases/consolidated-list/consolidated-list.use-case';
import { ConsolidatedPayUseCase } from '@/modules/finance/use-cases/consolidated-pay/consolidated-pay.use-case';
import { TransactionCreateUseCase } from '@/modules/finance/use-cases/transaction-create/transaction-create.use-case';
import { TransactionUpdateUseCase } from '@/modules/finance/use-cases/transaction-update/transaction-update.use-case';
import { BillPayUseCase } from '@/modules/finance/use-cases/bill-pay/bill-pay.use-case';
import { TagResolveService } from '@/modules/finance/services/tag-resolve/tag-resolve.service';

export interface PlanItem {
  action: string;
  params?: unknown;
}

export interface ActionResult {
  action: string;
  ok: boolean;
  data?: unknown;
  error?: string;
  candidates?: { id: string; description: string }[];
}

interface Input {
  notebookId: string;
  items: PlanItem[];
  expect: 'query' | 'command';
  /** Ids que apareceram numa leitura desta rodada, mais os da linha aberta na tela. */
  knownIds: Set<string>;
}

const MAX_ITEMS = 10;

type Handler = (
  notebookId: string,
  params: Record<string, unknown>,
) => Promise<unknown>;

/**
 * A fronteira de segurança. O agente propõe; quem executa é isto, com o notebookId
 * que nós injetamos. Ele nunca toca o banco e nunca escolhe o escopo.
 */
@Injectable()
export class ActionRunnerService {
  private readonly logger = new Logger(ActionRunnerService.name);
  private readonly handlers: Record<ActionName, Handler>;

  constructor(
    private readonly paymentMethodList: PaymentMethodListService,
    private readonly paymentMethodCreate: PaymentMethodCreateService,
    private readonly tagList: TagListService,
    private readonly tagCreate: TagCreateService,
    private readonly tagResolve: TagResolveService,
    private readonly transactionList: TransactionListService,
    private readonly transactionDelete: TransactionDeleteService,
    private readonly trancheList: TrancheListService,
    private readonly tranchePay: TranchePayService,
    private readonly billList: BillListService,
    private readonly billCreate: BillCreateService,
    private readonly billUpdate: BillUpdateService,
    private readonly paymentMethodResolve: PaymentMethodResolveService,
    private readonly report: ReportService,
    private readonly consolidatedList: ConsolidatedListUseCase,
    private readonly consolidatedPay: ConsolidatedPayUseCase,
    private readonly transactionCreate: TransactionCreateUseCase,
    private readonly transactionUpdate: TransactionUpdateUseCase,
    private readonly billPay: BillPayUseCase,
  ) {
    this.handlers = {
      list_payment_methods: (notebookId) => this.paymentMethodList.exec({ notebookId }),
      list_tags: (notebookId) => this.tagList.exec({ notebookId }),
      list_transactions: async (notebookId, p) => {
        const [tag] = p.tag
          ? await this.tagResolve.exec({ notebookId, texts: [p.tag as string] })
          : [];
        return this.transactionList.exec({
          notebookId,
          from: p.from as string,
          to: p.to as string,
          type: p.type as TransactionType | undefined,
          tagId: tag?.id,
          limit: (p.limit as number | undefined) ?? 50,
        });
      },
      list_bills: (notebookId, p) =>
        this.billList.exec({
          notebookId,
          from: p.from as string,
          to: p.to as string,
          status: p.status as 'paid' | 'pending' | undefined,
        }),
      list_tranches: (notebookId, p) =>
        this.trancheList.exec({
          notebookId,
          transactionId: p.transactionId as string,
        }),
      get_report: (notebookId, p) =>
        this.report.exec({
          notebookId,
          from: p.from as string,
          to: p.to as string,
          groupBy: p.groupBy as 'tag' | 'payment_method' | 'none',
          type: p.type as TransactionType | undefined,
        }),
      list_consolidated: (notebookId, p) =>
        this.consolidatedList.exec({
          notebookId,
          from: p.from as string,
          to: p.to as string,
        }),

      create_transaction: (notebookId, p) =>
        this.transactionCreate.exec({
          notebookId,
          description: p.description as string,
          amount: p.amount as number,
          type: p.type as TransactionType,
          paymentMethod: p.paymentMethod as string,
          date: p.date as string | undefined,
          tags: p.tags as string[] | undefined,
          installments: p.installments as number | undefined,
        }),
      update_transaction: (notebookId, p) =>
        this.transactionUpdate.exec({
          notebookId,
          id: p.id as string,
          description: p.description as string | undefined,
          amount: p.amount as number | undefined,
          date: p.date as string | undefined,
        }),
      delete_transaction: (notebookId, p) =>
        this.transactionDelete.exec({ notebookId, ids: [p.id as string] }),
      pay_tranche: async (notebookId, p) => {
        const tranches = await this.trancheList.exec({
          notebookId,
          transactionId: p.transactionId as string,
        });
        const target = p.number
          ? tranches.find((tranche) => tranche.number === p.number)
          : tranches.find((tranche) => !tranche.paidAt);
        if (!target)
          throw new ValidationError('Não achei essa parcela em aberto');
        return this.tranchePay.exec({ notebookId, trancheId: target.id });
      },
      pay_bill: (notebookId, p) =>
        this.billPay.exec({
          notebookId,
          billId: p.billId as string,
          amount: p.amount as number | undefined,
          date: p.date as string | undefined,
          occurrenceDate: p.occurrenceDate as string | undefined,
          paymentMethod: p.paymentMethod as string | undefined,
        }),
      pay_consolidated: (notebookId, p) =>
        this.consolidatedPay.exec({ notebookId, cycleId: p.cycleId as string }),
      create_payment_method: (notebookId, p) =>
        this.paymentMethodCreate.exec({
          notebookId,
          description: p.description as string,
          kind: p.kind as 'cash' | 'debit' | 'credit' | 'pix' | 'transfer',
          closingDay: p.closingDay as number | undefined,
          dueDay: p.dueDay as number | undefined,
        }),
      create_tag: (notebookId, p) =>
        this.tagCreate.exec({ notebookId, description: p.description as string }),
      create_bill: async (notebookId, p) => {
        const method = await this.paymentMethodResolve.exec({
          notebookId,
          text: p.paymentMethod as string,
        });
        const [tag] = p.tag
          ? await this.tagResolve.exec({ notebookId, texts: [p.tag as string] })
          : [];
        // O agente só cadastra conta a pagar; receber ainda não está no catálogo.
        return this.billCreate.exec({
          notebookId,
          type: TransactionType.Expense,
          description: p.description as string,
          predictedAmount: p.predictedAmount as number,
          frequency: p.frequency as BillFrequency,
          paymentMethodId: method.id,
          dueDay: p.dueDay as number | undefined,
          dueDate: p.dueDate as string | undefined,
          tagId: tag?.id,
        });
      },
      update_bill: (notebookId, { id, ...changes }) =>
        // `changes` já passou pelo catálogo: só tem os campos declarados lá.
        this.billUpdate.exec({ notebookId, id: id as string, ...changes }),
    };
  }

  async exec({
    notebookId,
    items,
    expect,
    knownIds,
  }: Input): Promise<ActionResult[]> {
    if (items.length > MAX_ITEMS) {
      throw new ValidationError(`O plano passou de ${MAX_ITEMS} ações`);
    }

    // Validação de todos antes de executar qualquer um. Erro de schema é erro
    // do agente, e ele conserta se souber qual foi — `throw` aqui matava o
    // turno inteiro com "Não entendi direito". Validar tudo antes é o que
    // mantém a invariante de que plano inválido não executa nada pela metade.
    const planned: { action: ActionName; params: Record<string, unknown> }[] =
      [];
    const invalid: ActionResult[] = [];

    for (const item of items) {
      try {
        if (!isActionName(item.action)) {
          throw new ValidationError(`Ação desconhecida: ${item.action}`);
        }
        if (ACTIONS[item.action].kind !== expect) {
          throw new ValidationError(
            `${item.action} é ${ACTIONS[item.action].kind} e veio no lugar de ${expect}`,
          );
        }

        const params = validateParams(item.action, item.params);

        // Id inventado não existe — e se existir, é de outro registro.
        if (
          (item.action === 'update_transaction' ||
            item.action === 'delete_transaction' ||
            item.action === 'update_bill') &&
          !knownIds.has(params.id as string)
        ) {
          throw new ValidationError(
            `${item.action} exige um id vindo de uma leitura desta conversa`,
          );
        }
        // Sem o mês, o dia novo valeria também para o passado.
        if (item.action === 'update_bill' && params.dueDay !== undefined && !params.dueDayFrom) {
          throw new ValidationError('update_bill.dueDay exige dueDayFrom');
        }

        planned.push({ action: item.action, params });
      } catch (error) {
        if (!(error instanceof DomainError)) throw error;
        this.logger.warn(`Plano inválido em ${item.action}: ${error.message}`);
        invalid.push({ action: item.action, ok: false, error: error.message });
      }
    }

    if (invalid.length > 0) return invalid;

    const results: ActionResult[] = [];

    for (const { action, params } of planned) {
      try {
        results.push({
          action,
          ok: true,
          data: await this.handlers[action](notebookId, params),
        });
      } catch (error) {
        // Erro de domínio volta ao agente como resultado: é assim que ele
        // pergunta "qual cartão?" em vez de inventar. O resto sobe e o job
        // tenta de novo.
        if (!(error instanceof DomainError)) throw error;
        results.push({
          action,
          ok: false,
          error: error.message,
          ...(error instanceof AmbiguousError
            ? { candidates: error.candidates }
            : {}),
        });
      }
    }

    return results;
  }
}
