import { RolesGuard } from '../auth/roles.guard';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ActivityLogService } from './activity-log.service';
import type { AuthUser } from '../auth/types/auth-user.type';
import { ListActivityLogsDto } from './dto/list-activity-logs.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Controller, Get, Inject, Query, UseGuards } from '@nestjs/common';

@Controller('activity-logs')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ActivityLogController {
  constructor(
    @Inject(ActivityLogService)
    private readonly activityLogService: ActivityLogService,
  ) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: ListActivityLogsDto) {
    return this.activityLogService.list(user, query);
  }
}
