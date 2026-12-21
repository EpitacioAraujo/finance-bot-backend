import { Injectable } from '@nestjs/common';
import { AdminUser, toAdminUser } from '@/modules/users/admin-user';
import { phoneVariants } from '@/modules/users/phone';
import { UserFindByPhoneService } from '@/modules/users/services/user-find-by-phone/user-find-by-phone.service';
import { ClerkUserCreateService } from '@/modules/users/services/clerk-user-create/clerk-user-create.service';
import { UserProvisionService } from '@/modules/users/services/user-provision/user-provision.service';
import { ConflictError } from '@/shared/errors';

interface Input {
  name: string;
  email: string;
  phone: string;
}

/**
 * Conta no Clerk + linha no banco. Telefone que o bot já conhece, sem login, é
 * adotado pela conta nova; telefone que já tem login é recusado — a conta velha
 * ficaria órfã no Clerk.
 */
@Injectable()
export class AdminUserCreateUseCase {
  constructor(
    private readonly findByPhone: UserFindByPhoneService,
    private readonly clerkUserCreate: ClerkUserCreateService,
    private readonly provision: UserProvisionService,
  ) {}

  async exec({ name, email, phone }: Input): Promise<AdminUser> {
    const existing = await this.findByPhone.exec({ phone });
    if (existing?.authSubject) throw new ConflictError('Telefone já tem conta');

    const digits = phoneVariants(phone)[0];
    const account = await this.clerkUserCreate.exec({ email, name, phone: digits });
    const user = await this.provision.exec({ sub: account.id, phone: digits, name });

    return toAdminUser(user, {
      id: account.id,
      email,
      lastSignInAt: null,
      banned: false,
    });
  }
}
