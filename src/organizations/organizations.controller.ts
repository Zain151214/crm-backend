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
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { OrganizationsService } from './organizations.service';
import { ListOrganizationsDto } from './dto/list-organizations.dto';
import { CreateOrganizationDto } from './dto/create-organization.dto';

@Controller('organizations')
@UseGuards(JwtAuthGuard, RolesGuard)
export class OrganizationsController {
  constructor(
    @Inject(OrganizationsService)
    private readonly organizationsService: OrganizationsService,
  ) {}

  @Post()
  @Roles('admin')
  create(@Body() dto: CreateOrganizationDto) {
    return this.organizationsService.create(dto);
  }

  @Get()
  @Roles('admin')
  list(@Query() query: ListOrganizationsDto) {
    return this.organizationsService.listAllExceptDefault(query);
  }

  @Get(':id')
  @Roles('admin')
  getById(@Param('id') id: string) {
    return this.organizationsService.getByIdForAdmin(id);
  }
}
