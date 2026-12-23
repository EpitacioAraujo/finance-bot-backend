import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ulid } from 'ulid';
import {
  BillEntity,
  BillFrequency,
} from '@/modules/finance/entities/bill.entity';
import { NotebookEntity } from '@/modules/finance/entities/notebook.entity';
import { PaymentMethodEntity } from '@/modules/finance/entities/payment-method.entity';
import { TransactionType } from '@/modules/finance/entities/transaction.entity';
import { applyBillSchedule } from '@/modules/finance/rules';
import { planOf } from '@/modules/finance/plan';
import { cycleDueIn } from '@/modules/finance/services/cycle-resolve/cycle-resolve.service';
import { isoToday } from '@/shared/date';
import { NotFoundError, ValidationError } from '@/shared/errors';

export interface BillCreateInput {
  notebookId: string;
  description: string;
  type: TransactionType;
  predictedAmount: number;
  frequency: BillFrequency;
  paymentMethodId: string;
  dueDate?: string | null;
  dueDay?: number | null;
  tagId?: string | null;
  notes?: string | null;
  active?: boolean;
  /** '2027-01': o plano em que a recorrente começa. Omitido, o atual. */
  month?: string;
}

@Injectable()
export class BillCreateService {
  constructor(
    @InjectRepository(BillEntity)
    private readonly repo: Repository<BillEntity>,
    @InjectRepository(NotebookEntity)
    private readonly notebooks: Repository<NotebookEntity>,
    @InjectRepository(PaymentMethodEntity)
    private readonly methods: Repository<PaymentMethodEntity>,
  ) {}

  async exec(input: BillCreateInput): Promise<BillEntity> {
    if (input.predictedAmount <= 0) {
      throw new ValidationError('O valor previsto precisa ser maior que zero');
    }

    const description = input.description.trim();
    if (!description) throw new ValidationError('Informe a descrição da conta');

    const notebook = await this.notebooks.findOne({ where: { id: input.notebookId } });
    if (!notebook) throw new NotFoundError('Caderno não encontrado');
    const method = await this.methods.findOne({
      where: { id: input.paymentMethodId, notebookId: input.notebookId },
    });
    if (!method) throw new NotFoundError('Forma de pagamento não encontrada');

    const current = planOf(notebook.turnDays, isoToday(notebook.timezone));
    const month = input.month ?? current;
    if (month < current) throw new ValidationError('A conta não pode começar num plano que já passou');

    const bill = this.repo.create({
      id: ulid(),
      notebookId: input.notebookId,
      description,
      type: input.type,
      predictedAmount: input.predictedAmount,
      frequency: input.frequency,
      paymentMethodId: input.paymentMethodId,
      dueDate: input.dueDate ?? null,
      dueDay: input.dueDay ?? null,
      tagId: input.tagId ?? null,
      notes: input.notes ?? null,
      active: input.active ?? true,
      // No cartão, a cobrança cai antes: começa com a fatura que vence no plano.
      firstDate: cycleDueIn(method, month)?.startDate ?? `${month}-01`,
    });
    applyBillSchedule(bill);

    return this.repo.save(bill);
  }
}
