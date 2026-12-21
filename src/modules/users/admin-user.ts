import { UserEntity } from '@/modules/users/entities/user.entity';
import { EffectiveRole, effectiveRole } from '@/modules/users/roles';
import { ClerkUserView } from '@/modules/users/services/clerk-user-list/clerk-user-list.service';

export interface AdminUser {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  role: EffectiveRole;
  active: boolean;
  lastSignInAt: string | null;
  createdAt: string;
}

/** Linha do banco + o que o Clerk sabe dela. Sem conta no Clerk, só o banco. */
export const toAdminUser = (
  user: UserEntity,
  account: ClerkUserView | undefined,
): AdminUser => ({
  id: user.id,
  name: user.name,
  phone: user.phone,
  email: account?.email ?? null,
  role: effectiveRole(user.role, account?.email ?? null),
  active: user.active,
  lastSignInAt: account?.lastSignInAt ?? null,
  createdAt: user.createdAt.toISOString(),
});
