import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { ulid } from 'ulid';
import { UserEntity } from '@/modules/users/entities/user.entity';
import { phoneVariants } from '@/modules/users/phone';

interface Input {
  /** `sub` do token: o identificador do usuário no provedor de login. */
  sub: string;
  /** Do `public_metadata` do Clerk, que só o admin escreve. */
  phone: string;
  name: string;
}

/**
 * Login → usuário no banco, criando se preciso. O provedor é a autoridade sobre
 * quem entrou; aqui só existe o vínculo com a linha de `users`, porque tudo o
 * mais no sistema aponta para o id local, não para o `sub`.
 */
@Injectable()
export class UserProvisionService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly repo: Repository<UserEntity>,
  ) {}

  async exec({ sub, phone, name }: Input): Promise<UserEntity> {
    const linked = await this.repo.findOne({ where: { authSubject: sub } });
    if (linked) return linked;

    // Usuário que o bot criou antes do login, ou vinculado a outra conta do
    // provedor (troca de provedor, conta recriada): o telefone foi posto na
    // conta pelo admin, então a linha adota o `sub` novo.
    const variants = phoneVariants(phone);
    const byPhone = await this.repo.findOne({
      where: { phone: In(variants) },
    });
    if (byPhone) {
      byPhone.authSubject = sub;
      return this.repo.save(byPhone);
    }

    return this.repo.save(
      this.repo.create({ id: ulid(), authSubject: sub, phone: variants[0], name }),
    );
  }
}
