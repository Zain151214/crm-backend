import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Request } from 'express';
import { verify } from 'jsonwebtoken';
import { getJwtSecret } from './jwt-secret.util';
import { AuthUser } from './types/auth-user.type';

type RequestWithUser = Request & { user?: AuthUser };

@Injectable()
export class JwtAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const authHeader = request.headers.authorization;
    const bearerToken =
      typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : null;
    const token = (bearerToken ?? '').trim();

    if (!token) {
      throw new UnauthorizedException(
        'Missing authentication: send Authorization: Bearer <token> or accessToken cookie.',
      );
    }

    const secret = getJwtSecret();

    try {
      const payload = verify(token, secret, {
        algorithms: ['HS256'],
      }) as AuthUser;
      request.user = payload;
      return true;
    } catch {
      throw new UnauthorizedException('Invalid or expired token.');
    }
  }
}
