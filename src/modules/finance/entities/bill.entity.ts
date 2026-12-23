import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '@/shared/entities/base.entity';
import { decimalTransformer } from '@/shared/decimal.transformer';
import { NotebookEntity } from './notebook.entity';
import { PaymentMethodEntity } from './payment-method.entity';
import { TagEntity } from './tag.entity';
import { TransactionType } from './transaction.entity';

export type BillFrequency = 'none' | 'monthly' | 'yearly';

export const BILL_FREQUENCIES: readonly BillFrequency[] = [
  'none',
  'monthly',
  'yearly',
];

/**
 * Conta a pagar ou a receber — previsão, não fato consumado. Não tem flag de
 * pago: está paga porque existe transaction com este billId na janela. E a
 * ocorrência recorrente não vira linha: é expandida na leitura a partir de
 * frequency + dueDay.
 */
@Entity('bills')
export class BillEntity extends BaseEntity {
  @Column('varchar', { length: 26 })
  notebookId!: string;

  @ManyToOne(() => NotebookEntity)
  @JoinColumn({ name: 'notebook_id' })
  notebook?: NotebookEntity;

  @Column('text')
  description!: string;

  /** expense = a pagar, income = a receber. Vira o `type` da transação que quita. */
  @Column('varchar', { length: 10 })
  type!: TransactionType;

  @Column('decimal', {
    precision: 15,
    scale: 2,
    transformer: decimalTransformer,
  })
  predictedAmount!: number;

  /** Preenchido só quando frequency = none. */
  @Column('date', { nullable: true })
  dueDate!: string | null;

  /** Preenchido em todas as outras frequency. */
  @Column('smallint', { nullable: true })
  dueDay!: number | null;

  /**
   * Dias antigos da mensal, em ordem: `{ until: '2026-12', day: 10 }` = era dia
   * 10 até dezembro. Depois do último `until` vale o `dueDay`.
   */
  @Column('jsonb', { default: [] })
  previousDueDays!: { until: string; day: number }[];

  @Column('varchar', { length: 10 })
  frequency!: BillFrequency;

  @Column('varchar', { length: 26 })
  paymentMethodId!: string;

  @ManyToOne(() => PaymentMethodEntity)
  @JoinColumn({ name: 'payment_method_id' })
  paymentMethod?: PaymentMethodEntity;

  @Column('varchar', { length: 26, nullable: true })
  tagId!: string | null;

  @ManyToOne(() => TagEntity, { nullable: true })
  @JoinColumn({ name: 'tag_id' })
  tag?: TagEntity | null;

  /**
   * A recorrente não tem ocorrência antes deste dia. Null = desde o mês do
   * cadastro, nas que são de antes de existir plano.
   */
  @Column('date', { nullable: true })
  firstDate!: string | null;

  /**
   * '2027-01': último mês em que a recorrente vale. Null = sem fim. Encerrar
   * corta só dali para a frente; mês já pago aparece mesmo depois do fim.
   */
  @Column('varchar', { length: 7, nullable: true })
  lastMonth!: string | null;

  @Column('boolean', { default: true })
  active!: boolean;

  @Column('text', { nullable: true })
  notes!: string | null;
}
