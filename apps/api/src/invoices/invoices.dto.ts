import { Transform, Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, MaxLength, Min } from 'class-validator';
import { PAYMENT_METHODS, type PaymentMethod } from '@vtp/shared';
import { PaginationQueryDto } from '../common/pagination.dto';

export class InvoiceQueryDto extends PaginationQueryDto {
  /** Comma-separated invoice statuses */
  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsUUID()
  customerId?: string;

  /** Only invoices with a remaining balance */
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  unpaid?: boolean;
}

export class RecordPaymentDto {
  /** Amount in cents (CAD) */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  amountCents: number;

  @IsIn(PAYMENT_METHODS)
  method: PaymentMethod;

  @IsString()
  @Length(2, 60)
  reference: string;

  @IsOptional()
  @IsDateString()
  receivedAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class GenerateInvoiceDto {
  @IsUUID()
  transportOrderId: string;
}
