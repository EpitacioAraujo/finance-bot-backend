import { Injectable } from '@nestjs/common';
import { clerk } from '@/modules/users/clerk';

export interface ClerkUserView {
  id: string;
  email: string | null;
  lastSignInAt: string | null;
  banned: boolean;
}

/** O que só o Clerk sabe sobre cada conta: e-mail, último login, banimento. */
@Injectable()
export class ClerkUserListService {
  async exec({ ids }: { ids: string[] }): Promise<ClerkUserView[]> {
    // Lista vazia no filtro o Clerk ignora, e devolveria a instância inteira.
    if (!ids.length) return [];
    const { data } = await clerk.users.getUserList({ userId: ids, limit: 500 });
    return data.map((user) => ({
      id: user.id,
      email: user.primaryEmailAddress?.emailAddress ?? null,
      lastSignInAt: user.lastSignInAt
        ? new Date(user.lastSignInAt).toISOString()
        : null,
      banned: user.banned,
    }));
  }
}
