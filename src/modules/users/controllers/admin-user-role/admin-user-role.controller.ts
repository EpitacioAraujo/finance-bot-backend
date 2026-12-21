import { Body, Controller, Param, Patch, UseGuards } from '@nestjs/common';
import { IsIn } from 'class-validator';
import { AuthGuard, CurrentUser } from '@/modules/users/auth.guard';
import { SuperAdminGuard } from '@/modules/users/admin.guard';
import { UserRole } from '@/modules/users/entities/user.entity';
import { UserUpdateService } from '@/modules/users/services/user-update/user-update.service';
import { ForbiddenError } from '@/shared/errors';

export class AdminUserRoleBodyDto {
  @IsIn(['user', 'admin']) role!: UserRole;
}

/**
 * Só o super admin chega aqui, e ele não tem papel no banco que valha alguma
 * coisa — mudar a própria linha não teria efeito, então é recusado.
 */
@Controller('admin/users')
@UseGuards(AuthGuard, SuperAdminGuard)
export class AdminUserRoleController {
  constructor(private readonly userUpdate: UserUpdateService) {}

  @Patch(':id/role')
  async exec(
    @CurrentUser() actorId: string,
    @Param('id') id: string,
    @Body() body: AdminUserRoleBodyDto,
  ): Promise<{ id: string; role: UserRole }> {
    if (id === actorId) throw new ForbiddenError('Não dá para alterar a si mesmo');
    const user = await this.userUpdate.exec({ id, role: body.role });
    return { id: user.id, role: user.role };
  }
}
