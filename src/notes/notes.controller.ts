import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { NotesService } from './notes.service';
import { RolesGuard } from '../auth/roles.guard';
import { ListNotesDto } from './dto/list-notes.dto';
import { CreateNoteDto } from './dto/create-note.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthUser } from '../auth/types/auth-user.type';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@Controller('customers/:customerId/notes')
@UseGuards(JwtAuthGuard, RolesGuard)
export class NotesController {
  constructor(
    @Inject(NotesService) private readonly notesService: NotesService,
  ) {}

  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Param('customerId') customerId: string,
    @Body() dto: CreateNoteDto,
  ) {
    return this.notesService.create(user, customerId, dto);
  }

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Param('customerId') customerId: string,
    @Query() query: ListNotesDto,
  ) {
    return this.notesService.listByCustomer(user, customerId, query);
  }

  @Get(':noteId')
  getById(
    @CurrentUser() user: AuthUser,
    @Param('customerId') customerId: string,
    @Param('noteId') noteId: string,
  ) {
    return this.notesService.getById(user, customerId, noteId);
  }
}
