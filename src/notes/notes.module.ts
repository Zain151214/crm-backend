import { Module } from '@nestjs/common';
import { NotesService } from './notes.service';
import { AuthModule } from '../auth/auth.module';
import { NotesController } from './notes.controller';
import { ActivityLogModule } from '../activity-log/activity-log.module';

@Module({
  imports: [AuthModule, ActivityLogModule],
  controllers: [NotesController],
  providers: [NotesService],
})
export class NotesModule {}
