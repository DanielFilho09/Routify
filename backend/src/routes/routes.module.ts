import { Module } from '@nestjs/common';
import { RoutesService } from './routes.service';
import { RoutesController } from './routes.controller';
import { GeocodingService } from './geocoding.service';
import { OptimizationService } from './optimization.service';

@Module({
  providers: [RoutesService, GeocodingService, OptimizationService],
  controllers: [RoutesController],
  exports: [RoutesService],
})
export class RoutesModule {}
