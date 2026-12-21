import { Controller, Get, UseGuards } from '@nestjs/common';
import { AuthGuard, CurrentRole, CurrentUserEntity } from '@/modules/users/auth.guard';
import { UserEntity } from '@/modules/users/entities/user.entity';
import { EffectiveRole } from '@/modules/users/roles';

export interface MeOutput {
  id: string;
  name: string;
  role: EffectiveRole;
}

/** O front decide por aqui se mostra o link do painel admin. */
@Controller('me')
@UseGuards(AuthGuard)
export class MeController {
  @Get()
  exec(
    @CurrentUserEntity() user: UserEntity,
    @CurrentRole() role: EffectiveRole,
  ): MeOutput {
    return { id: user.id, name: user.name, role };
  }
}
