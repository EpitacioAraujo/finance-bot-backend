import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserEntity } from './entities/user.entity';
import { UserResolveService } from './services/user-resolve/user-resolve.service';
import { UserProvisionService } from './services/user-provision/user-provision.service';

/**
 * Quem é a pessoa. Não importa nenhum outro módulo — `finance` e `whatsapp`
 * importam este.
 *
 * Exporta o TypeOrmModule porque o `AuthGuard` é instanciado no módulo do
 * controller, e de lá precisa resolver o repositório de usuário.
 */
@Module({
  imports: [TypeOrmModule.forFeature([UserEntity])],
  providers: [UserResolveService, UserProvisionService],
  exports: [TypeOrmModule, UserResolveService, UserProvisionService],
})
export class UsersModule {}
