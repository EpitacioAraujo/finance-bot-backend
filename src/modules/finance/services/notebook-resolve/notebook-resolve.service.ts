import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { ulid } from 'ulid';
import { NotebookEntity } from '@/modules/finance/entities/notebook.entity';
import { NotebookMemberEntity } from '@/modules/finance/entities/notebook-member.entity';
import { NotFoundError } from '@/shared/errors';

interface Input {
  userId: string;
  /** Qual caderno o cliente pediu. Omitido, vale o default do usuário. */
  notebookId?: string;
}

/**
 * Usuário → caderno, criando o primeiro quando ele não tem nenhum. Sem isso,
 * quem entra pela primeira vez tomaria 404 em tudo.
 */
@Injectable()
export class NotebookResolveService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(NotebookMemberEntity)
    private readonly members: Repository<NotebookMemberEntity>,
  ) {}

  async exec({ userId, notebookId }: Input): Promise<string> {
    if (notebookId) {
      // Pedir um caderno de que não se é membro é indistinguível de pedir um
      // que não existe: 404 nos dois casos, para não confirmar a existência.
      const member = await this.members.findOne({
        where: { userId, notebookId },
      });
      if (!member) throw new NotFoundError('Caderno não encontrado');
      return member.notebookId;
    }

    const preferred = await this.members.findOne({
      where: { userId, isDefault: true },
    });
    if (preferred) return preferred.notebookId;

    return this.dataSource.transaction(async (manager) => {
      const notebook = await manager.save(
        manager.create(NotebookEntity, { id: ulid(), name: 'Principal' }),
      );
      await manager.save(
        manager.create(NotebookMemberEntity, {
          notebookId: notebook.id,
          userId,
          isDefault: true,
        }),
      );
      return notebook.id;
    });
  }
}
