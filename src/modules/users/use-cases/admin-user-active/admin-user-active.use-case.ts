import { Injectable } from '@nestjs/common';
import { AdminUser, toAdminUser } from '@/modules/users/admin-user';
import { EffectiveRole } from '@/modules/users/roles';
import { UserGetService } from '@/modules/users/services/user-get/user-get.service';
import { UserUpdateService } from '@/modules/users/services/user-update/user-update.service';
import { ClerkUserListService } from '@/modules/users/services/clerk-user-list/clerk-user-list.service';
import { ClerkUserBanService } from '@/modules/users/services/clerk-user-ban/clerk-user-ban.service';
import { ForbiddenError } from '@/shared/errors';

interface Input {
  actor: { id: string; role: EffectiveRole };
  id: string;
  active: boolean;
}

/**
 * Desativar vale nos dois lados: no banco o bot para de atender, no Clerk as
 * sessões caem e o login é recusado. Reativar desfaz os dois.
 */
@Injectable()
export class AdminUserActiveUseCase {
  constructor(
    private readonly userGet: UserGetService,
    private readonly clerkUserList: ClerkUserListService,
    private readonly userUpdate: UserUpdateService,
    private readonly clerkUserBan: ClerkUserBanService,
  ) {}

  async exec({ actor, id, active }: Input): Promise<AdminUser> {
    if (id === actor.id) throw new ForbiddenError('Não dá para alterar a si mesmo');

    const target = await this.userGet.exec({ id });
    const [account] = await this.clerkUserList.exec({
      ids: target.authSubject ? [target.authSubject] : [],
    });
    const before = toAdminUser(target, account);
    if (before.role === 'super_admin') {
      throw new ForbiddenError('O super admin não pode ser alterado');
    }
    if (before.role === 'admin' && actor.role !== 'super_admin') {
      throw new ForbiddenError('Só o super admin altera outro admin');
    }

    const user = await this.userUpdate.exec({ id, active });
    // Sem conta no Clerk (usuário que só existe pelo WhatsApp), o banco basta.
    if (target.authSubject) {
      await this.clerkUserBan.exec({ id: target.authSubject, banned: !active });
    }
    return toAdminUser(user, account);
  }
}
