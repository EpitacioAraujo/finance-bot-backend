import { Controller, Get, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@/modules/users/auth.guard';
import { AdminGuard } from '@/modules/users/admin.guard';
import { AdminUser } from '@/modules/users/admin-user';
import { AdminUserListUseCase } from '@/modules/users/use-cases/admin-user-list/admin-user-list.use-case';

@Controller('admin/users')
@UseGuards(AuthGuard, AdminGuard)
export class AdminUserListController {
  constructor(private readonly useCase: AdminUserListUseCase) {}

  @Get()
  async exec(): Promise<AdminUser[]> {
    return this.useCase.exec();
  }
}
