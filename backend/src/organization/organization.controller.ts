import { Controller, Post, Get, Delete, Body, UseGuards, Param, Req } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AdminGuard } from '../auth/admin.guard';
import { OrganizationService } from './organization.service';

@Controller('organization')
@UseGuards(JwtAuthGuard)
export class OrganizationController {
  constructor(private orgService: OrganizationService) {}

  @Post()
  async createOrg(@Req() req: any, @Body() body: { name: string }) {
    return this.orgService.createOrganization(req.user.id, body.name);
  }

  @Post('invite')
  @UseGuards(AdminGuard)
  async invite(@Req() req: any, @Body() body: { email: string }) {
    return this.orgService.inviteUser(req.user.id, req.user.organizationId, body.email);
  }

  @Get('members')
  async getMembers(@Req() req: any) {
    if (!req.user.organizationId) {
      return [];
    }
    return this.orgService.getMembers(req.user.organizationId);
  }

  @Delete('members/:id')
  @UseGuards(AdminGuard)
  async removeMember(@Req() req: any, @Param('id') memberId: string) {
    return this.orgService.removeMember(req.user.id, req.user.organizationId, memberId);
  }
}
