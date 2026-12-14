import { IsIn, IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../common/pagination.dto';

export class ActivityQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['VEHICLE', 'INSPECTION', 'DISPATCH', 'TRANSPORT_ORDER', 'INVOICE', 'DRIVER', 'USER'])
  entityType?: string;

  @IsOptional()
  @IsUUID()
  vehicleId?: string;

  @IsOptional()
  @IsUUID()
  dispatchId?: string;

  @IsOptional()
  @IsUUID()
  transportOrderId?: string;
}
