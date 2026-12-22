import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  BillEntity,
  BillFrequency,
} from '@/modules/finance/entities/bill.entity';
import { NotebookEntity } from '@/modules/finance/entities/notebook.entity';
import { applyBillSchedule } from '@/modules/finance/rules';
import { addMonths, isoToday, monthKey } from '@/shared/date';
import { NotFoundError, ValidationError } from '@/shared/errors';

export interface BillUpdateInput {
  notebookId: string;
  id: string;
  description?: string;
  predictedAmount?: number;
  frequency?: BillFrequency;
  dueDate?: string | null;
  dueDay?: number | null;
  paymentMethodId?: string;
  tagId?: string | null;
  notes?: string | null;
  active?: boolean;
  /** '2027-01' encerra a recorrente nesse mês; null tira o fim. */
  lastMonth?: string | null;
}

@Injectable()
export class BillUpdateService {
  constructor(
    @InjectRepository(BillEntity)
    private readonly repo: Repository<BillEntity>,
    @InjectRepository(NotebookEntity)
    private readonly notebooks: Repository<NotebookEntity>,
  ) {}

  async exec({ notebookId, id, ...fields }: BillUpdateInput): Promise<BillEntity> {
    const bill = await this.repo.findOne({ where: { id, notebookId } });
    if (!bill) throw new NotFoundError('Conta não encontrada');

    Object.assign(bill, fields);
    applyBillSchedule(bill);

    if (fields.lastMonth) {
      if (bill.frequency === 'none') {
        throw new ValidationError('Só conta recorrente pode ser encerrada');
      }
      const notebook = await this.notebooks.findOne({ where: { id: notebookId } });
      if (!notebook) throw new NotFoundError('Caderno não encontrado');
      // O mês anterior tira a conta já deste; antes dele seria apagar passado.
      const earliest = monthKey(addMonths(isoToday(notebook.timezone), -1));
      if (fields.lastMonth < earliest) {
        throw new ValidationError('O último mês não pode ser antes do mês passado');
      }
    }

    return this.repo.save(bill);
  }
}
