import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Roles, type AuthUser } from '../common/auth.decorators';
import { GenerateInvoiceDto, InvoiceQueryDto, RecordPaymentDto } from './invoices.dto';
import { InvoicesService } from './invoices.service';

@ApiTags('Invoices')
@ApiBearerAuth()
@Roles('FINANCE_MANAGER')
@Controller('invoices')
export class InvoicesController {
  constructor(private readonly invoices: InvoicesService) {}

  @Get()
  list(@Query() query: InvoiceQueryDto) {
    return this.invoices.list(query);
  }

  /** Outstanding balances, aging and monthly billing. */
  @Get('summary')
  summary() {
    return this.invoices.summary();
  }

  /** Preview the invoice a transport order would generate (nothing is saved). */
  @Get('preview/:orderId')
  preview(@Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.invoices.preview(orderId);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.invoices.get(id);
  }

  /** Queue invoice generation as a background job. */
  @Post('generate')
  @HttpCode(202)
  generate(@Body() dto: GenerateInvoiceDto, @CurrentUser() user: AuthUser) {
    return this.invoices.generate(dto.transportOrderId, user);
  }

  @Post(':id/payments')
  recordPayment(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RecordPaymentDto, @CurrentUser() user: AuthUser) {
    return this.invoices.recordPayment(id, dto, user);
  }

  @Post(':id/void')
  void(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.invoices.void(id, user);
  }
}
