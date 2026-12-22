import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { IsEmail, IsString, Matches, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { AuthGuard } from '@/modules/users/auth.guard';
import { AdminGuard } from '@/modules/users/admin.guard';
import { AdminUser } from '@/modules/users/admin-user';
import { AdminUserCreateUseCase } from '@/modules/users/use-cases/admin-user-create/admin-user-create.use-case';

export class AdminUserCreateBodyDto {
  @IsString() @MinLength(1) name!: string;
  @IsEmail() email!: string;
  /**
   * Com DDI 55 e DDD; pontuação é ignorada. Sem o 55 o número não casa com o do
   * WhatsApp, e a mesma pessoa vira dois usuários.
   */
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.replace(/\D/g, '') : value,
  )
  @Matches(/^55\d{10,11}$/, { message: 'Informe o telefone com 55 e DDD' })
  phone!: string;
}

@Controller('admin/users')
@UseGuards(AuthGuard, AdminGuard)
export class AdminUserCreateController {
  constructor(private readonly useCase: AdminUserCreateUseCase) {}

  @Post()
  async exec(@Body() body: AdminUserCreateBodyDto): Promise<AdminUser> {
    return this.useCase.exec(body);
  }
}
