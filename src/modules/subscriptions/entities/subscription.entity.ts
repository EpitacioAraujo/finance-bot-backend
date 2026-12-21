import { Column, Entity } from 'typeorm';
import { BaseEntity } from '@/shared/entities/base.entity';

/**
 * Só a tabela. Não existe plano pago ainda, então não existe service, rota nem
 * provedor de cobrança — quando existir, a FK em `users` já está no lugar.
 */
@Entity('subscriptions')
export class SubscriptionEntity extends BaseEntity {
  /** Null = sem vencimento. */
  @Column('date', { nullable: true })
  validUntil!: string | null;
}
