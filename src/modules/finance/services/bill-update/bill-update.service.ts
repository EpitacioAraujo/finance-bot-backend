import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  BillEntity,
  BillFrequency,
} from '@/modules/finance/entities/bill.entity';
import { NotebookEntity } from '@/modules/finance/entities/notebook.entity';
import { dueDayIn } from '@/modules/finance/services/bill-list/bill-list.service';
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
  /** '2027-01': o `dueDay` novo vale deste mês em diante. Omitido, vale em todos. */
  dueDayFrom?: string;
}

@Injectable()
export class BillUpdateService {
  constructor(
    @InjectRepository(BillEntity)
    private readonly repo: Repository<BillEntity>,
    @InjectRepository(NotebookEntity)
    private readonly notebooks: Repository<NotebookEntity>,
  ) {}

  async exec({ notebookId, id, dueDayFrom, ...fields }: BillUpdateInput): Promise<BillEntity> {
    const bill = await this.repo.findOne({ where: { id, notebookId } });
    if (!bill) throw new NotFoundError('Conta não encontrada');

    if (fields.description !== undefined && !fields.description.trim()) {
      throw new ValidationError('Informe a descrição da conta');
    }

    // Antes do assign: é o dia antigo que fica guardado.
    if (dueDayFrom && fields.dueDay != null) {
      const until = monthKey(addMonths(`${dueDayFrom}-01`, -1));
      bill.previousDueDays = [
        ...bill.previousDueDays.filter((previous) => previous.until < until),
        { until, day: dueDayIn(bill, until) },
      ];
    }

    Object.assign(bill, fields);
    applyBillSchedule(bill);

    if (fields.lastMonth || dueDayFrom) {
      if (fields.lastMonth && bill.frequency === 'none') {
        throw new ValidationError('Só conta recorrente pode ser encerrada');
      }
      if (dueDayFrom && bill.frequency !== 'monthly') {
        throw new ValidationError('Só conta mensal muda de dia a partir de um mês');
      }
      const notebook = await this.notebooks.findOne({ where: { id: notebookId } });
      if (!notebook) throw new NotFoundError('Caderno não encontrado');
      const today = isoToday(notebook.timezone);
      if (dueDayFrom && dueDayFrom < monthKey(today)) {
        throw new ValidationError('O dia novo não pode valer para mês passado');
      }
      // O mês anterior tira a conta já deste; antes dele seria apagar passado.
      if (fields.lastMonth && fields.lastMonth < monthKey(addMonths(today, -1))) {
        throw new ValidationError('O último mês não pode ser antes do mês passado');
      }
    }

    return this.repo.save(bill);
  }
}
