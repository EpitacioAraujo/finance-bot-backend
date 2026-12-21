import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  createParamDecorator,
} from '@nestjs/common';
import { Request } from 'express';
import { NotebookResolveService } from '@/modules/finance/services/notebook-resolve/notebook-resolve.service';

/**
 * Roda depois do `AuthGuard`, que deixou `userId` na requisição. Traduz pessoa
 * em caderno, que é o escopo de tudo daqui para dentro.
 */
@Injectable()
export class CurrentNotebookGuard implements CanActivate {
  constructor(private readonly notebookResolve: NotebookResolveService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<Request & { userId?: string; notebookId?: string }>();
    if (!request.userId) throw new UnauthorizedException('Sem usuário');

    request.notebookId = await this.notebookResolve.exec({
      userId: request.userId,
      notebookId: request.header('x-notebook-id'),
    });
    return true;
  }
}

export const CurrentNotebook = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string => {
    const request = context
      .switchToHttp()
      .getRequest<Request & { notebookId?: string }>();
    return request.notebookId!;
  },
);
