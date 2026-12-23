import { Column, Entity } from 'typeorm';
import { BaseEntity } from '@/shared/entities/base.entity';
import type { TurnDays } from '@/modules/finance/plan';

/**
 * O escopo de tudo no `finance`. Antes era o usuário; virou o caderno para que
 * duas pessoas possam ver as mesmas contas.
 */
@Entity('notebooks')
export class NotebookEntity extends BaseEntity {
  @Column('text')
  name!: string;

  /** "Hoje" é do caderno: quem lança sem data lança no dia dele. */
  @Column('varchar', { length: 40, default: 'America/Sao_Paulo' })
  timezone!: string;

  /** Em que dia os planos viram: ver `plan.ts`. */
  @Column('jsonb', { default: [] })
  turnDays!: TurnDays;
}
