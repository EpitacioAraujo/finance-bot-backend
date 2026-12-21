import { Injectable } from '@nestjs/common';
import { AdminUser, toAdminUser } from '@/modules/users/admin-user';
import { UserListService } from '@/modules/users/services/user-list/user-list.service';
import { ClerkUserListService } from '@/modules/users/services/clerk-user-list/clerk-user-list.service';

@Injectable()
export class AdminUserListUseCase {
  constructor(
    private readonly userList: UserListService,
    private readonly clerkUserList: ClerkUserListService,
  ) {}

  async exec(): Promise<AdminUser[]> {
    const users = await this.userList.exec();
    const accounts = await this.clerkUserList.exec({
      ids: users.flatMap((user) => (user.authSubject ? [user.authSubject] : [])),
    });
    const byId = new Map(accounts.map((account) => [account.id, account]));
    return users.map((user) =>
      toAdminUser(user, user.authSubject ? byId.get(user.authSubject) : undefined),
    );
  }
}
