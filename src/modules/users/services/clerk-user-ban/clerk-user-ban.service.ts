import { Injectable } from '@nestjs/common';
import { clerk } from '@/modules/users/clerk';

/** Banir encerra as sessões abertas e impede login novo; desbanir desfaz. */
@Injectable()
export class ClerkUserBanService {
  async exec({ id, banned }: { id: string; banned: boolean }): Promise<void> {
    if (banned) await clerk.users.banUser(id);
    else await clerk.users.unbanUser(id);
  }
}
