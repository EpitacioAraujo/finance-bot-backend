import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  PaymentMethodEntity,
  PaymentMethodKind,
} from '@/modules/finance/entities/payment-method.entity';
import { applyPaymentMethodKind } from '@/modules/finance/rules';
import { NotFoundError } from '@/shared/errors';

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

    Object.assign(method, fields);
    applyPaymentMethodKind(method);

    return this.repo.save(method);
  }
}
