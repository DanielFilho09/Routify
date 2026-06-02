import {
  Controller,
  Post,
  Get,
  Param,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  Body,
  Req,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RoutesService } from './routes.service';
import { RouteStopInput } from './optimization.service';

@Controller()
@UseGuards(JwtAuthGuard)
export class RoutesController {
  constructor(private routesService: RoutesService) {}

  @Post('upload')
  @UseInterceptors(FileInterceptor('file'))
  async uploadFile(@UploadedFile() file: any) {
    if (!file) {
      throw new BadRequestException('No file uploaded. Please upload a CSV or Excel file.');
    }
    return this.routesService.processSpreadsheet(file.buffer);
  }

  @Post('routes/generate')
  async generateRoute(@Req() req: any, @Body() body: { stops: RouteStopInput[] }) {
    if (!body.stops || body.stops.length === 0) {
      throw new BadRequestException('Stops list cannot be empty.');
    }
    const route = await this.routesService.generateRoute(
      req.user.id,
      req.user.organizationId,
      body.stops,
    );
    return {
      ...route,
      googleMapsUrl: this.getGoogleMapsUrl(route.stops),
    };
  }

  @Get('routes')
  async getRoutes(@Req() req: any) {
    if (!req.user.organizationId) {
      return [];
    }
    const routes = await this.routesService.getRoutes(req.user.organizationId);
    return routes.map((r) => ({
      ...r,
      googleMapsUrl: this.getGoogleMapsUrl(r.stops),
    }));
  }

  @Get('routes/:id')
  async getRouteById(@Req() req: any, @Param('id') id: string) {
    const route = await this.routesService.getRouteById(id, req.user.organizationId);
    return {
      ...route,
      googleMapsUrl: this.getGoogleMapsUrl(route.stops),
    };
  }

  private getGoogleMapsUrl(stops: any[]): string {
    if (stops.length === 0) return '';
    const origin = `${stops[0].lat},${stops[0].lng}`;
    const destination = `${stops[0].lat},${stops[0].lng}`; // Round trip back to origin

    // Exclude origin and limit waypoints to avoid breaking browser URLs
    const maxWaypoints = 20;
    const waypointsStops = stops.slice(1);
    const truncatedWaypoints = waypointsStops.slice(0, maxWaypoints);

    const waypoints = truncatedWaypoints.map((s) => `${s.lat},${s.lng}`).join('|');
    return `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${destination}&waypoints=${waypoints}`;
  }
}
