import { Body, Controller, Param, Patch, UseGuards } from '@nestjs/common';
import { IsBoolean } from 'class-validator';
import { AuthGuard, CurrentRole, CurrentUser } from '@/modules/users/auth.guard';
import { AdminGuard } from '@/modules/users/admin.guard';
import { AdminUser } from '@/modules/users/admin-user';
import { EffectiveRole } from '@/modules/users/roles';
import { AdminUserActiveUseCase } from '@/modules/users/use-cases/admin-user-active/admin-user-active.use-case';

export class AdminUserActiveBodyDto {
  @IsBoolean() active!: boolean;
}

@Controller('admin/users')
@UseGuards(AuthGuard, AdminGuard)
export class AdminUserActiveController {
  constructor(private readonly useCase: AdminUserActiveUseCase) {}

  @Patch(':id/active')
  async exec(
    @CurrentUser() actorId: string,
    @CurrentRole() actorRole: EffectiveRole,
    @Param('id') id: string,
    @Body() body: AdminUserActiveBodyDto,
  ): Promise<AdminUser> {
    return this.useCase.exec({
      actor: { id: actorId, role: actorRole },
      id,
      active: body.active,
    });
  }
}
