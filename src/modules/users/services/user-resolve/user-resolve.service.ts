import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { UserEntity } from '@/modules/users/entities/user.entity';
import { phoneVariants } from '@/modules/users/phone';

/** Telefone do WhatsApp → usuário. Na web quem resolve é o `AuthGuard`. */
@Injectable()
export class UserResolveService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly repo: Repository<UserEntity>,
  ) {}

  async exec({ phone }: { phone: string }): Promise<UserEntity | null> {
    // Coluna undefined o TypeORM ignora, e a consulta viraria `WHERE active`,
    // devolvendo a conta de outra pessoa.
    if (!phone) return null;
    // Quem entrou primeiro pela web foi gravado com o 9; o WhatsApp manda sem.
    return this.repo.findOne({
      where: { phone: In(phoneVariants(phone)), active: true },
    });
  }
}
