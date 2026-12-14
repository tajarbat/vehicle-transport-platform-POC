import { IsIn, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../common/pagination.dto';

export class DriverQueryDto extends PaginationQueryDto {
  /** Comma-separated driver statuses */
  @IsOptional()
  @IsString()
  status?: string;
}

export class UpdateDriverStatusDto {
  /** Only availability can be toggled manually; Assigned / On trip are set by dispatches. */
  @IsIn(['AVAILABLE', 'OFF_DUTY'])
  status: 'AVAILABLE' | 'OFF_DUTY';
}
