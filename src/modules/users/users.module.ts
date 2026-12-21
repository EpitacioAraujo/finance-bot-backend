import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserEntity } from './entities/user.entity';
import { UserResolveService } from './services/user-resolve/user-resolve.service';
import { UserProvisionService } from './services/user-provision/user-provision.service';
import { UserListService } from './services/user-list/user-list.service';
import { UserGetService } from './services/user-get/user-get.service';
import { UserFindByPhoneService } from './services/user-find-by-phone/user-find-by-phone.service';
import { UserUpdateService } from './services/user-update/user-update.service';
import { ClerkUserListService } from './services/clerk-user-list/clerk-user-list.service';
import { ClerkUserCreateService } from './services/clerk-user-create/clerk-user-create.service';
import { ClerkUserBanService } from './services/clerk-user-ban/clerk-user-ban.service';
import { AdminUserListUseCase } from './use-cases/admin-user-list/admin-user-list.use-case';
import { AdminUserCreateUseCase } from './use-cases/admin-user-create/admin-user-create.use-case';
import { AdminUserActiveUseCase } from './use-cases/admin-user-active/admin-user-active.use-case';
import { MeController } from './controllers/me/me.controller';
import { AdminUserListController } from './controllers/admin-user-list/admin-user-list.controller';
import { AdminUserCreateController } from './controllers/admin-user-create/admin-user-create.controller';
import { AdminUserActiveController } from './controllers/admin-user-active/admin-user-active.controller';
import { AdminUserRoleController } from './controllers/admin-user-role/admin-user-role.controller';

/**
 * Quem é a pessoa, e o painel admin que gerencia isso. Não importa nenhum outro
 * módulo — `finance` e `whatsapp` importam este.
 *
 * Exporta o TypeOrmModule porque o `AuthGuard` é instanciado no módulo do
 * controller, e de lá precisa resolver o repositório de usuário.
 */
@Module({
  imports: [TypeOrmModule.forFeature([UserEntity])],
  controllers: [
    MeController,
    AdminUserListController,
    AdminUserCreateController,
    AdminUserActiveController,
    AdminUserRoleController,
  ],
  providers: [
    UserResolveService,
    UserProvisionService,
    UserListService,
    UserGetService,
    UserFindByPhoneService,
    UserUpdateService,
    ClerkUserListService,
    ClerkUserCreateService,
    ClerkUserBanService,
    AdminUserListUseCase,
    AdminUserCreateUseCase,
    AdminUserActiveUseCase,
  ],
  exports: [TypeOrmModule, UserResolveService, UserProvisionService],
})
export class UsersModule {}
