import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '@/shared/entities/base.entity';
import { NotebookEntity } from './notebook.entity';

@Entity('tags')
@Index('IDX_tags_notebook_description', ['notebookId', 'description'], {
  unique: true,
})
export class TagEntity extends BaseEntity {
  @Column('varchar', { length: 26 })
  notebookId!: string;

  @ManyToOne(() => NotebookEntity)
  @JoinColumn({ name: 'notebook_id' })
  notebook?: NotebookEntity;

  @Column('text')
  description!: string;
}
