import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { CONDITION_RATINGS, INSPECTION_KINDS, INSPECTION_STATUSES, type ConditionRating } from '@vtp/shared';
import { PaginationQueryDto } from '../common/pagination.dto';
import { DamageDto } from '../vehicles/vehicles.dto';

export class SaveInspectionDto {
  @IsOptional()
  @IsIn(CONDITION_RATINGS)
  exteriorCondition?: ConditionRating;

  @IsOptional()
  @IsIn(CONDITION_RATINGS)
  interiorCondition?: ConditionRating;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(2_000_000)
  odometerKm?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  fuelLevelPct?: number;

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
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(60, { each: true })
  missingAccessories?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  notes?: string;
}

export class CompleteInspectionDto extends SaveInspectionDto {
  @IsIn(CONDITION_RATINGS)
  override exteriorCondition: ConditionRating;

  @IsIn(CONDITION_RATINGS)
  override interiorCondition: ConditionRating;

  /** Release the vehicle to dispatch immediately after completing. */
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  markReady?: boolean;
}

export class InspectionQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(INSPECTION_STATUSES)
  status?: 'IN_PROGRESS' | 'COMPLETED';

  @IsOptional()
  @IsIn(INSPECTION_KINDS)
  kind?: 'ARRIVAL' | 'FULL';

  @IsOptional()
  @IsUUID()
  warehouseId?: string;

  @IsOptional()
  @IsUUID()
  vehicleId?: string;
}

export class PhotoUploadDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  caption?: string;
}
