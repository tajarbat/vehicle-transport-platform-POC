import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Roles, type AuthUser } from '../common/auth.decorators';
import { CompleteInspectionDto, InspectionQueryDto, PhotoUploadDto, SaveInspectionDto } from './inspections.dto';
import { InspectionsService } from './inspections.service';

@ApiTags('Inspections')
@ApiBearerAuth()
@Controller('inspections')
export class InspectionsController {
  constructor(private readonly inspections: InspectionsService) {}

  @Get()
  list(@Query() query: InspectionQueryDto) {
    return this.inspections.list(query);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.inspections.get(id);
  }

  /** Start a pre-dispatch inspection for a vehicle that is awaiting inspection. */
  @Roles('WAREHOUSE_MANAGER')
  @Post('start/:vehicleId')
  start(@Param('vehicleId', ParseUUIDPipe) vehicleId: string, @CurrentUser() user: AuthUser) {
    return this.inspections.start(vehicleId, user);
  }

  /** Save draft inspection results. */
  @Roles('WAREHOUSE_MANAGER')
  @Patch(':id')
  save(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SaveInspectionDto) {
    return this.inspections.save(id, dto);
  }

  @Roles('WAREHOUSE_MANAGER')
  @Post(':id/complete')
  complete(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CompleteInspectionDto, @CurrentUser() user: AuthUser) {
    return this.inspections.complete(id, dto, user);
  }

  @Roles('WAREHOUSE_MANAGER')
  @Post(':id/cancel')
  cancel(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.inspections.cancel(id, user);
  }

  /** Upload up to 12 photos (JPEG, PNG, WebP, HEIC) as multipart field "photos". */
  @Roles('WAREHOUSE_MANAGER')
  @Post(':id/photos')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { photos: { type: 'array', items: { type: 'string', format: 'binary' } }, caption: { type: 'string' } },
    },
  })
  @UseInterceptors(FilesInterceptor('photos', 12))
  upload(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFiles() files: Express.Multer.File[],
    @Body() dto: PhotoUploadDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.inspections.addPhotos(id, files, dto.caption, user);
  }

  @Roles('WAREHOUSE_MANAGER')
  @Delete(':id/photos/:photoId')
  removePhoto(@Param('id', ParseUUIDPipe) id: string, @Param('photoId', ParseUUIDPipe) photoId: string) {
    return this.inspections.removePhoto(id, photoId);
  }
}
