import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Request } from 'express';
import { EffectiveRole } from '@/modules/users/roles';

const roleOf = (context: ExecutionContext): EffectiveRole | undefined =>
  context.switchToHttp().getRequest<Request & { role?: EffectiveRole }>().role;

/** Roda depois do `AuthGuard`, que deixou o papel na requisição. */
@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const role = roleOf(context);
    if (role !== 'admin' && role !== 'super_admin') {
      throw new ForbiddenException('Só admin');
    }
    return true;
  }
}

@Injectable()
export class SuperAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    if (roleOf(context) !== 'super_admin') {
      throw new ForbiddenException('Só o super admin');
    }
    return true;
  }
}
