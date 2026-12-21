import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { UserEntity } from '@/modules/users/entities/user.entity';
import { phoneVariants } from '@/modules/users/phone';

/**
 * Como o `UserResolveService`, mas sem filtrar `active`: aqui a pergunta é se o
 * telefone já é de alguém, não se esse alguém pode usar o bot.
 */
@Injectable()
export class UserFindByPhoneService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly repo: Repository<UserEntity>,
  ) {}

  async exec({ phone }: { phone: string }): Promise<UserEntity | null> {
    return this.repo.findOne({ where: { phone: In(phoneVariants(phone)) } });
  }
}
