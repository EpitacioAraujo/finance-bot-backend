import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, Repository } from 'typeorm';
import {
  PaymentMethodEntity,
  PaymentMethodKind,
} from '@/modules/finance/entities/payment-method.entity';
import { applyPaymentMethodKind } from '@/modules/finance/rules';
import { ConflictError, NotFoundError, ValidationError } from '@/shared/errors';

export interface PaymentMethodUpdateInput {
  notebookId: string;
  id: string;
  description?: string;
  kind?: PaymentMethodKind;
  closingDay?: number | null;
  dueDay?: number | null;
  showInBills?: boolean;
  active?: boolean;
}

@Injectable()
export class PaymentMethodUpdateService {
  constructor(
    @InjectRepository(PaymentMethodEntity)
    private readonly repo: Repository<PaymentMethodEntity>,
  ) {}

  async exec({
    notebookId,
    id,
    ...fields
  }: PaymentMethodUpdateInput): Promise<PaymentMethodEntity> {
    const method = await this.repo.findOne({ where: { id, notebookId } });
    if (!method) throw new NotFoundError('Forma de pagamento não encontrada');

    if (fields.description !== undefined) {
      const description = fields.description.trim();
      if (!description) throw new ValidationError('Informe o nome da forma de pagamento');
      // Sem isto a duplicata estoura no índice único como erro 500.
      const existing = await this.repo.findOne({
        where: { notebookId, description, id: Not(id) },
      });
      if (existing) {
        throw new ConflictError(`A forma de pagamento "${description}" já existe`);
      }
      fields.description = description;
    }

    Object.assign(method, fields);
    applyPaymentMethodKind(method);

    return this.repo.save(method);
  }
}
