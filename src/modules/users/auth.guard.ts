import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  createParamDecorator,
} from '@nestjs/common';
import { Request } from 'express';
import { JWTPayload, createRemoteJWKSet, jwtVerify } from 'jose';
import { env } from '@/config/env';
import { UserEntity } from '@/modules/users/entities/user.entity';
import { UserProvisionService } from '@/modules/users/services/user-provision/user-provision.service';
import { EffectiveRole, effectiveRole } from '@/modules/users/roles';

/**
 * Constante de módulo porque o `jose` cacheia as chaves aqui dentro: uma
 * instância por processo, não uma por requisição.
 */
const JWKS = createRemoteJWKSet(
  new URL(`${env.auth.issuer}/.well-known/jwks.json`),
);

/**
 * Login válido, mas sem acesso ao app. O front mostra a tela "Sem acesso" por
 * este código; o 403 comum (falta de papel) não o carrega.
 */
const NO_ACCESS = 'NO_ACCESS';

/**
 * Session token do Clerk verificado à mão: assinatura pelo JWKS, `iss` e `azp`.
 * `phone` e `name` não vêm por padrão — são claims customizados no painel
 * (Sessions → Customize session token): `public_metadata.phone`, que o admin
 * preenche ao criar a conta, `first_name` e `primary_email_address`, que diz
 * quem é o super admin.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly provision: UserProvisionService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const header = request.header('authorization') ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) throw new UnauthorizedException('Token ausente');

    let claims: JWTPayload;
    try {
      claims = (
        await jwtVerify(token, JWKS, { issuer: env.auth.issuer })
      ).payload;
    } catch {
      // A mensagem do jose diz qual validação caiu; para quem chama é 401 igual.
      throw new UnauthorizedException('Token inválido');
    }

    // O Clerk não tem audience: o `azp` diz de qual origem o token saiu, e só o
    // nosso front pode usá-lo — sem isso, outro site da mesma instância serviria.
    if (claims.azp !== env.app.frontendUrl) {
      throw new UnauthorizedException('Token de outra origem');
    }

    // A identidade do bot é o telefone, então um token sem telefone não serve
    // para nada aqui — mesmo assinado.
    const phone = claims.phone;
    if (!claims.sub || typeof phone !== 'string' || !phone) {
      throw new ForbiddenException({
        code: NO_ACCESS,
        message: 'Conta sem telefone cadastrado',
      });
    }

    const user = await this.provision.exec({
      sub: claims.sub,
      phone,
      name: typeof claims.name === 'string' ? claims.name : phone,
    });
    if (!user.active) {
      throw new ForbiddenException({ code: NO_ACCESS, message: 'Usuário inativo' });
    }

    const email = typeof claims.email === 'string' ? claims.email : null;
    const scoped = request as Request & {
      userId?: string;
      currentUser?: UserEntity;
      role?: EffectiveRole;
    };
    scoped.userId = user.id;
    scoped.currentUser = user;
    scoped.role = effectiveRole(user.role, email);
    return true;
  }
}

/** A entidade que o guard já carregou. Evita buscar o mesmo usuário de novo. */
export const CurrentUserEntity = createParamDecorator(
  (_data: unknown, context: ExecutionContext): UserEntity => {
    const request = context
      .switchToHttp()
      .getRequest<Request & { currentUser?: UserEntity }>();
    // Sem guard na rota o campo não existe: recusar aqui é 401, e não um 500
    // no primeiro `user.id` lá adiante.
    if (!request.currentUser) throw new UnauthorizedException('Sem usuário');
    return request.currentUser;
  },
);

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string => {
    const request = context
      .switchToHttp()
      .getRequest<Request & { userId?: string }>();
    return request.userId!;
  },
);

/** Papel efetivo que o guard calculou: o do banco, ou `super_admin` pelo e-mail. */
export const CurrentRole = createParamDecorator(
  (_data: unknown, context: ExecutionContext): EffectiveRole => {
    const request = context
      .switchToHttp()
      .getRequest<Request & { role?: EffectiveRole }>();
    if (!request.role) throw new UnauthorizedException('Sem usuário');
    return request.role;
  },
);
