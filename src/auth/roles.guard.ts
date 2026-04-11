import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ROLES_KEY } from './roles.decorator';
import { AuthUser } from './types/auth-user.type';

@Injectable()
export class RolesGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const handler = context.getHandler();
    const controllerClass = context.getClass();

    const requiredRoles =
      (Reflect.getMetadata(ROLES_KEY, handler) as
        | Array<'admin' | 'member'>
        | undefined) ??
      (Reflect.getMetadata(ROLES_KEY, controllerClass) as
        | Array<'admin' | 'member'>
        | undefined);

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<{ user?: AuthUser }>();
    const user = request.user;
    if (!user || !requiredRoles.includes(user.role)) {
      throw new ForbiddenException('Insufficient role permissions.');
    }
    return true;
  }
}
