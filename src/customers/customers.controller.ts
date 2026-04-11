import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Put,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CustomersService } from './customers.service';
import { ListCustomersDto } from './dto/list-customers.dto';
import type { AuthUser } from '../auth/types/auth-user.type';
import { AssignCustomerDto } from './dto/assign-customer.dto';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@Controller('customers')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CustomersController {
  constructor(
    @Inject(CustomersService)
    private readonly customersService: CustomersService,
  ) {}

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateCustomerDto) {
    return this.customersService.create(user, dto);
  }

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: ListCustomersDto) {
    return this.customersService.list(user, query);
  }

  @Get('deleted')
  listDeleted(@CurrentUser() user: AuthUser, @Query() query: ListCustomersDto) {
    return this.customersService.listDeleted(user, query);
  }

  @Get(':id')
  getById(@CurrentUser() user: AuthUser, @Param('id') customerId: string) {
    return this.customersService.getById(user, customerId);
  }

  @Patch(':id/assign')
  @Roles('admin')
  assign(
    @CurrentUser() user: AuthUser,
    @Param('id') customerId: string,
    @Body() dto: AssignCustomerDto,
  ) {
    return this.customersService.assignCustomer(user, customerId, dto);
  }

  @Put(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') customerId: string,
    @Body() dto: UpdateCustomerDto,
  ) {
    return this.customersService.updateCustomer(user, customerId, dto);
  }

  @Delete(':id')
  softDelete(@CurrentUser() user: AuthUser, @Param('id') customerId: string) {
    return this.customersService.softDeleteCustomer(user, customerId);
  }

  @Patch(':id/restore')
  restore(@CurrentUser() user: AuthUser, @Param('id') customerId: string) {
    return this.customersService.restoreCustomer(user, customerId);
  }
}
