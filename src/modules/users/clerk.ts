import { createClerkClient } from '@clerk/backend';
import { env } from '@/config/env';

/** Cliente da Backend API do Clerk. Constante de módulo, como o JWKS do guard. */
export const clerk = createClerkClient({ secretKey: env.auth.clerkSecretKey });
