import { env } from '@/config/env';
import { UserRole } from '@/modules/users/entities/user.entity';

export type EffectiveRole = UserRole | 'super_admin';

/** O e-mail do env vence o banco: o super admin não depende de linha nenhuma. */
export const effectiveRole = (
  role: UserRole,
  email: string | null,
): EffectiveRole =>
  email?.toLowerCase() === env.auth.superAdminEmail ? 'super_admin' : role;
