import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { CONDITION_RATINGS, DAMAGE_SEVERITIES, VEHICLE_STATUSES, type ConditionRating, type DamageSeverity, type VehicleStatus } from '@vtp/shared';
import { PaginationQueryDto } from '../common/pagination.dto';
import { CreateOrderDto } from '../orders/orders.dto';

const upperTrim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toUpperCase() : value);
const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const bool = ({ value }: { value: unknown }) => value === true || value === 'true';

export class DamageDto {
  @IsString()
  @Length(2, 60)
  area: string;

  @IsString()
  @Length(2, 40)
  type: string;

  @IsIn(DAMAGE_SEVERITIES)
  severity: DamageSeverity;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  note?: string;
}

export class CreateVehicleDto {
  /** 17-character VIN (I, O and Q are not allowed) */
  @Transform(upperTrim)
  @Matches(/^[A-HJ-NPR-Z0-9]{17}$/, { message: 'VIN must be 17 characters (letters I, O and Q are not allowed)' })
  vin: string;

  @Transform(trim)
  @IsString()
  @Length(2, 40)
  make: string;

  @Transform(trim)
  @IsString()
  @Length(1, 60)
  model: string;

  @Type(() => Number)
  @IsInt()
  @Min(1981)
  @Max(new Date().getFullYear() + 2)
  year: number;

  @Transform(trim)
  @IsString()
  @Length(2, 40)
  color: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(40)
  trim?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(2_000_000)
  odometerKm?: number;

  /** Attach to an existing transport order … */
  @ValidateIf((o: CreateVehicleDto) => !o.newOrder)
  @IsUUID()
  transportOrderId?: string;

  /** … or book a new one in the same step. */
  @IsOptional()
  @ValidateNested()
  @Type(() => CreateOrderDto)
  newOrder?: CreateOrderDto;

  /** false = pre-alert only (status Expected). */
  @Transform(bool)
  @IsBoolean()
  arrived: boolean = true;

  @IsOptional()
  @IsDateString()
  arrivedAt?: string;

  @IsOptional()
  @IsDateString()
  expectedAt?: string;

  @ValidateIf((o: CreateVehicleDto) => o.arrived)
  @IsUUID()
  warehouseId?: string;

  @ValidateIf((o: CreateVehicleDto) => o.arrived)
  @IsUUID()
  locationId?: string;

  @IsOptional()
  @IsIn(CONDITION_RATINGS)
  conditionSummary?: ConditionRating;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(6)
  keysCount?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => DamageDto)
  damages?: DamageDto[];

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  intakeNotes?: string;

  /** Move straight to the inspection queue after receiving. */
  @Transform(bool)
  @IsBoolean()
  queueForInspection: boolean = true;
}

export class ReceiveVehicleDto {
  @IsUUID()
  warehouseId: string;

  @IsUUID()
  locationId: string;

  @IsOptional()
  @IsDateString()
  arrivedAt?: string;

  @IsOptional()
  @IsIn(CONDITION_RATINGS)
  conditionSummary?: ConditionRating;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @Transform(bool)
  @IsBoolean()
  queueForInspection: boolean = true;
}

export class UpdateStatusDto {
  @IsIn(VEHICLE_STATUSES)
  status: VehicleStatus;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class RelocateVehicleDto {
  @IsUUID()
  locationId: string;
}

export class VehicleQueryDto extends PaginationQueryDto {
  /** Comma-separated statuses, e.g. ARRIVED,AWAITING_INSPECTION */
  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsUUID()
  warehouseId?: string;

  @IsOptional()
  @IsUUID()
  transportOrderId?: string;

  @IsOptional()
  @IsUUID()
  customerId?: string;

  @IsOptional()
  @IsIn(['PENDING', 'IN_PROGRESS', 'COMPLETED'])
  inspection?: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED';

  /** Only vehicles currently on a terminal lot */
  @IsOptional()
  @Transform(bool)
  @IsBoolean()
  inYard?: boolean;

  @IsOptional()
  @IsDateString()
  arrivedFrom?: string;

  @IsOptional()
  @IsDateString()
  arrivedTo?: string;
}
