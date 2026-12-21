import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserEntity, UserRole } from '@/modules/users/entities/user.entity';
import { NotFoundError } from '@/shared/errors';

interface Input {
  id: string;
  active?: boolean;
  role?: UserRole;
}

@Injectable()
export class UserUpdateService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly repo: Repository<UserEntity>,
  ) {}

  async exec({ id, active, role }: Input): Promise<UserEntity> {
    const user = await this.repo.findOne({ where: { id } });
    if (!user) throw new NotFoundError('Usuário não encontrado');
    if (active !== undefined) user.active = active;
    if (role !== undefined) user.role = role;
    return this.repo.save(user);
  }
}
