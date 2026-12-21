import { Injectable } from '@nestjs/common';
import { clerk } from '@/modules/users/clerk';
import { ConflictError, ValidationError } from '@/shared/errors';

interface Input {
  email: string;
  name: string;
  phone: string;
}

/**
 * Conta sem senha: a pessoa entra com o Google, ou define uma em "Esqueci a
 * senha". O telefone vai no `public_metadata`, de onde sai o claim do token.
 */
@Injectable()
export class ClerkUserCreateService {
  async exec({ email, name, phone }: Input): Promise<{ id: string }> {
    try {
      const user = await clerk.users.createUser({
        emailAddress: [email],
        firstName: name,
        publicMetadata: { phone },
        skipPasswordRequirement: true,
      });
      return { id: user.id };
    } catch (error) {
      // Erro da API do Clerk traz `errors[]` com código; o resto (rede) sobe.
      const first = (
        error as { errors?: { code?: string; message?: string; longMessage?: string }[] }
      ).errors?.[0];
      if (!first) throw error;
      if (first.code === 'form_identifier_exists') {
        throw new ConflictError('E-mail já tem conta');
      }
      throw new ValidationError(first.longMessage ?? first.message ?? 'Clerk recusou');
    }
  }
}
