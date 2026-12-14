import { Transform, Type } from 'class-transformer';
import { IsDateString, IsIn, IsOptional, IsString, IsUUID, Length, MaxLength } from 'class-validator';
import { PROVINCE_CODES, SERVICE_TYPES, type ServiceType } from '@vtp/shared';
import { PaginationQueryDto } from '../common/pagination.dto';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateOrderDto {
  @IsUUID()
  customerId: string;

  @IsIn(SERVICE_TYPES)
  serviceType: ServiceType;

  @Transform(trim)
  @IsString()
  @Length(3, 160)
  pickupAddress: string;

  @Transform(trim)
  @IsString()
  @Length(2, 80)
  pickupCity: string;

  @IsIn(PROVINCE_CODES)
  pickupProvince: string;

  @Transform(trim)
  @IsString()
  @Length(3, 160)
  deliveryAddress: string;

  @Transform(trim)
  @IsString()
  @Length(2, 80)
  deliveryCity: string;

  @IsIn(PROVINCE_CODES)
  deliveryProvince: string;

  @IsOptional()
  @IsDateString()
  requestedPickupDate?: string;

  @IsOptional()
  @IsDateString()
  requestedDeliveryDate?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(60)
  customerReference?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class OrderQueryDto extends PaginationQueryDto {
  /** Comma-separated order statuses */
  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsUUID()
  customerId?: string;

  /** Only orders that do not have an invoice yet */
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  uninvoiced?: boolean;
}

export class QuoteQueryDto {
  @IsString()
  @Length(2, 80)
  pickupCity: string;

  @IsString()
  @Length(2, 80)
  deliveryCity: string;

  @IsIn(SERVICE_TYPES)
  serviceType: ServiceType;

  @IsOptional()
  @Type(() => Number)
  vehicles?: number;
}
