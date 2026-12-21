import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { NotebookEntity } from './notebook.entity';

/**
 * N usuários ↔ N cadernos. Sem `BaseEntity`: a linha é o vínculo, não tem id
 * próprio — mesma escolha de `transaction_tag`.
 */
@Entity('notebook_members')
@Index('IDX_notebook_members_default', ['userId'], {
  unique: true,
  where: '"is_default"',
})
export class NotebookMemberEntity {
  @PrimaryColumn('varchar', { length: 26 })
  notebookId!: string;

  @ManyToOne(() => NotebookEntity)
  @JoinColumn({ name: 'notebook_id' })
  notebook?: NotebookEntity;

  /** Id opaco: `finance` não conhece a entidade de usuário. */
  @PrimaryColumn('varchar', { length: 26 })
  userId!: string;

  /** O caderno que o WhatsApp usa, e o da web quando o header não vem. */
  @Column('boolean', { default: false })
  isDefault!: boolean;
}
