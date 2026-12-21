import { Column, Entity } from 'typeorm';
import { BaseEntity } from '@/shared/entities/base.entity';

export type UserRole = 'user' | 'admin';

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

  /** O super admin não está aqui: é quem tem o e-mail de `SUPER_ADMIN_EMAIL`. */
  @Column('varchar', { length: 10, default: 'user' })
  role!: UserRole;

  /** Id opaco: `users` não conhece a entidade de assinatura. */
  @Column('varchar', { length: 26, nullable: true })
  subscriptionId!: string | null;
}
