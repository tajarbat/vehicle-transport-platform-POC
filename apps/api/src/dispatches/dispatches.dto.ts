import { Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsDateString, IsIn, IsOptional, IsString, IsUUID, Length, MaxLength } from 'class-validator';
import { PROVINCE_CODES } from '@vtp/shared';
import { PaginationQueryDto } from '../common/pagination.dto';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateDispatchDto {
  @IsUUID()
  transportOrderId: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  vehicleIds: string[];

  @IsUUID()
  driverId: string;

  /** Planned pickup (departure) time from the terminal */
  @IsDateString()
  scheduledAt: string;

  /** Override the delivery destination (defaults to the order's delivery address) */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(3, 160)
  destinationAddress?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(2, 80)
  destinationCity?: string;

  @IsOptional()
  @IsIn(PROVINCE_CODES)
  destinationProvince?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class UpdateDispatchStatusDto {
  @IsIn(['IN_TRANSIT', 'DELIVERED', 'CANCELLED'])
  status: 'IN_TRANSIT' | 'DELIVERED' | 'CANCELLED';

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class CheckCallDto {
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class DispatchQueryDto extends PaginationQueryDto {
  /** Comma-separated dispatch statuses */
  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsUUID()
  driverId?: string;
}
