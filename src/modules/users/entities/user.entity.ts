import { Column, Entity } from 'typeorm';
import { BaseEntity } from '@/shared/entities/base.entity';

@Entity('users')
export class UserEntity extends BaseEntity {
  /** O telefone do WhatsApp é a identidade. */
  @Column('varchar', { length: 20, unique: true })
  phone!: string;

  @Column('text')
  name!: string;

  /** Define o que é "hoje" às 23h. */
  @Column('varchar', { length: 40, default: 'America/Sao_Paulo' })
  timezone!: string;

  @Column('boolean', { default: true })
  active!: boolean;

  /**
   * O `sub` do token. Null nos usuários que existiam antes do login: o primeiro
   * acesso casa pelo telefone e preenche aqui.
   */
  @Column('varchar', { length: 64, unique: true, nullable: true })
  authSubject!: string | null;

  /** Id opaco: `users` não conhece a entidade de assinatura. */
  @Column('varchar', { length: 26, nullable: true })
  subscriptionId!: string | null;
}
