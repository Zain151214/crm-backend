import { JwtModule } from '@nestjs/jwt';
import { Module } from '@nestjs/common';
import { RolesGuard } from './roles.guard';
import { AuthService } from './auth.service';
import { ConfigModule } from '@nestjs/config';
import { JwtAuthGuard } from './jwt-auth.guard';
import { getJwtSecret } from './jwt-secret.util';
import { AuthController } from './auth.controller';
import { PrismaService } from '../prisma/prisma.service';

@Module({
  imports: [
    ConfigModule,
    JwtModule.registerAsync({
      global: true,
      useFactory: () => ({
        secret: getJwtSecret(),
        signOptions: { expiresIn: '1d', algorithm: 'HS256' },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, PrismaService, RolesGuard, JwtAuthGuard],
  exports: [JwtModule, PrismaService, RolesGuard, JwtAuthGuard],
})
export class AuthModule {}
