import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SubscriptionEntity } from './entities/subscription.entity';

/** Existe para a entidade entrar no schema. Sem provider, sem controller. */
@Module({
  imports: [TypeOrmModule.forFeature([SubscriptionEntity])],
})
export class SubscriptionsModule {}
