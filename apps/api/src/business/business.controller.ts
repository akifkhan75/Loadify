import { Controller, Post, Get, Param, Body, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { CreateRecurringTemplateDto, UploadShipmentsCsvDto } from './dto/business.dto.js';
import { BusinessService } from './business.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';

@Controller('v1/business')
@UseGuards(JwtAuthGuard)
export class BusinessController {
  constructor(private readonly businessService: BusinessService) {}

  @Post(':orgId/imports')
  async uploadCsv(
    @Param('orgId', new ParseUUIDPipe()) orgId: string,
    @CurrentUser() user: any,
    @Body() body: UploadShipmentsCsvDto
  ) {
    return this.businessService.uploadShipmentsCsv(orgId, user.id, body.rows);
  }

  @Get(':orgId/imports')
  async getImports(
    @Param('orgId', new ParseUUIDPipe()) orgId: string,
    @CurrentUser() user: any
  ) {
    return this.businessService.getImportBatches(orgId, user.id);
  }

  @Post(':orgId/recurring')
  async createRecurring(
    @Param('orgId', new ParseUUIDPipe()) orgId: string,
    @CurrentUser() user: any,
    @Body() body: CreateRecurringTemplateDto
  ) {
    return this.businessService.createRecurringTemplate(orgId, user.id, body.cronExpression, body.payloadTemplate, body.timezone);
  }

  @Get(':orgId/recurring')
  async getRecurring(
    @Param('orgId', new ParseUUIDPipe()) orgId: string,
    @CurrentUser() user: any
  ) {
    return this.businessService.getRecurringTemplates(orgId, user.id);
  }

  @Get(':orgId/dashboard')
  async getDashboard(@Param('orgId', new ParseUUIDPipe()) orgId: string, @CurrentUser() user: any) {
    return this.businessService.getDashboard(orgId, user.id);
  }

  @Get(':orgId/shipments')
  async getShipments(
    @Param('orgId', new ParseUUIDPipe()) orgId: string,
    @CurrentUser() user: any
  ) {
    return this.businessService.getOrgShipments(orgId, user.id);
  }
}
