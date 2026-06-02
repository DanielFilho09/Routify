import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { GeocodingService } from './geocoding.service';
import { OptimizationService, RouteStopInput } from './optimization.service';
import * as XLSX from 'xlsx';

@Injectable()
export class RoutesService {
  constructor(
    private prisma: PrismaService,
    private geocodingService: GeocodingService,
    private optimizationService: OptimizationService,
  ) {}

  /**
   * Parses uploaded Excel/CSV file, normalizes and geocodes addresses.
   */
  async processSpreadsheet(fileBuffer: Buffer) {
    let rawRows: any[] = [];
    try {
      const workbook = XLSX.read(fileBuffer, { type: 'buffer' });
      const sheetName = workbook.SheetNames[0];
      const sheet = workbook.Sheets[sheetName];
      rawRows = XLSX.utils.sheet_to_json(sheet);
    } catch (err: any) {
      throw new BadRequestException('Failed to read spreadsheet: ' + err.message);
    }

    if (rawRows.length === 0) {
      throw new BadRequestException('The uploaded spreadsheet is empty.');
    }

    const firstRow = rawRows[0];
    const keys = Object.keys(firstRow);

    const normalizeStr = (str: string) => {
      return str.normalize('NFD').replace(/[\u0300-\u036f]/g, "").toLowerCase();
    };

    const findKey = (candidates: string[]) => {
      return keys.find((k) => {
        const normalizedK = normalizeStr(k);
        return candidates.some((c) => normalizedK.includes(normalizeStr(c)));
      });
    };

    const nameKey = findKey(['unidade', 'escola', 'school', 'nome', 'name', 'cliente', 'customer', 'destinatario']) || keys[0];
    const addressKey = findKey(['endereco', 'address', 'logradouro', 'rua']) || keys[1];
    const neighborhoodKey = findKey(['bairro', 'neighborhood', 'distrito', 'regiao']);
    const cityKey = findKey(['cidade', 'city', 'municipio']);
    const zipKey = findKey(['cep', 'zip', 'postal']);
    
    // Detect coordinate columns
    const latKey = findKey(['latitude', 'lat']);
    const lngKey = findKey(['longitude', 'lng', 'lon', 'long']);
    const coordsKey = findKey(['coordenadas', 'coordinates', 'coords', 'latlng', 'lat/lng']);

    // Detect code/ID columns (e.g. GW-xxx)
    // Match 'gw', 'utm', 'cod', 'sigla', or 'id' (as a separate word to prevent false positive on 'unidade')
    const codeKey = keys.find(k => {
      const norm = normalizeStr(k);
      if (norm.includes('gw') || norm.includes('utm') || norm.includes('sigla') || norm.includes('cod')) {
        return true;
      }
      const words = norm.split(/[\s_\-\.\/]+/);
      return words.includes('id');
    }) || (keys[0] !== nameKey ? keys[0] : null);

    if (!addressKey) {
      throw new BadRequestException('Could not detect an address or street column in your file.');
    }

    const parsedStops: {
      name: string;
      address: string;
      originalAddress: string;
      lat?: number;
      lng?: number;
    }[] = [];

    const duplicatesSet = new Set<string>();
    let duplicateCount = 0;
    let emptyCount = 0;

    for (const row of rawRows) {
      let name = String(row[nameKey] || '').trim();
      if (codeKey && row[codeKey]) {
        const codeVal = String(row[codeKey]).trim();
        if (codeVal && codeVal !== name) {
          name = `${codeVal} - ${name}`;
        }
      }

      const addressVal = String(row[addressKey] || '').trim();

      if (!addressVal || !name) {
        emptyCount++;
        continue;
      }

      const neighborhood = neighborhoodKey ? String(row[neighborhoodKey] || '').trim() : '';
      const city = cityKey ? String(row[cityKey] || '').trim() : 'Fortaleza';
      const zip = zipKey ? String(row[zipKey] || '').trim() : '';

      // Parse latitude and longitude directly if present
      let fileLat: number | undefined;
      let fileLng: number | undefined;

      if (latKey && lngKey) {
        const parsedLat = parseFloat(String(row[latKey] || '').replace(',', '.').trim());
        const parsedLng = parseFloat(String(row[lngKey] || '').replace(',', '.').trim());
        if (!isNaN(parsedLat) && !isNaN(parsedLng)) {
          fileLat = parsedLat;
          fileLng = parsedLng;
        }
      } else if (coordsKey && row[coordsKey]) {
        const coordsVal = String(row[coordsKey]).trim();
        const parts = coordsVal.split(/[,;\s]+/);
        if (parts.length >= 2) {
          const parsedLat = parseFloat(parts[0].replace(',', '.').trim());
          const parsedLng = parseFloat(parts[1].replace(',', '.').trim());
          if (!isNaN(parsedLat) && !isNaN(parsedLng)) {
            fileLat = parsedLat;
            fileLng = parsedLng;
          }
        }
      }

      // Normalize full address string for geocoder (fallback)
      let fullAddress = addressVal;
      if (neighborhood) fullAddress += `, ${neighborhood}`;
      if (city) {
        fullAddress += `, ${city}`;
      } else {
        fullAddress += `, Fortaleza`;
      }
      fullAddress += `, CE, Brazil`;
      if (zip) fullAddress += `, CEP ${zip}`;

      const normalKey = fullAddress.toLowerCase();
      if (duplicatesSet.has(normalKey)) {
        duplicateCount++;
        continue;
      }
      duplicatesSet.add(normalKey);

      parsedStops.push({
        name,
        address: fullAddress,
        originalAddress: addressVal,
        lat: fileLat,
        lng: fileLng,
      });
    }

    // Geocode all stops (limited to 10 stops max)
    const limitedParsedStops = parsedStops.slice(0, 10);
    const geocodedStops: RouteStopInput[] = [];
    for (const stop of limitedParsedStops) {
      // If coordinates were already provided in the spreadsheet, use them directly!
      if (stop.lat !== undefined && stop.lng !== undefined) {
        geocodedStops.push({
          name: stop.name,
          address: stop.originalAddress,
          lat: stop.lat,
          lng: stop.lng,
        });
        continue;
      }

      // Fallback: Geocode via API
      try {
        const coords = await this.geocodingService.geocodeAddress(stop.address);
        geocodedStops.push({
          name: stop.name,
          address: stop.originalAddress,
          lat: coords.lat,
          lng: coords.lng,
        });
      } catch (err) {
        // Log error and fallback
        geocodedStops.push({
          name: stop.name,
          address: stop.originalAddress,
          lat: -3.731862, // Fortaleza center fallback
          lng: -38.52667,
        });
      }
    }

    // Intelligence Layer / Warnings
    const warnings: string[] = [];
    if (parsedStops.length > 10) {
      warnings.push(`Sua conta está limitada a 10 entregas por dia. Apenas os primeiros 10 endereços da planilha foram importados.`);
    }
    if (duplicateCount > 0) {
      warnings.push(`Removed ${duplicateCount} duplicate address entries from the file.`);
    }
    if (emptyCount > 0) {
      warnings.push(`Skipped ${emptyCount} rows due to missing client name or address fields.`);
    }
    if (geocodedStops.length > 50) {
      warnings.push(
        `Large route detected (${geocodedStops.length} stops). Nearest Neighbor & 2-opt heuristics will be applied for fast processing.`,
      );
    }

    // Cluster/Inefficient checks
    if (geocodedStops.length > 1) {
      let maxDist = 0;
      for (let i = 0; i < geocodedStops.length; i++) {
        for (let j = i + 1; j < geocodedStops.length; j++) {
          const dist = this.optimizationService.getDistance(
            geocodedStops[i].lat,
            geocodedStops[i].lng,
            geocodedStops[j].lat,
            geocodedStops[j].lng,
          );
          if (dist > maxDist) maxDist = dist;
        }
      }

      if (maxDist > 15) {
        warnings.push(
          `Clustering Alert: The maximum distance between stops is ${Math.round(maxDist)}km. We recommend segmenting these stops into different driver shifts.`,
        );
      }
    }

    return {
      stops: geocodedStops,
      warnings,
    };
  }

  /**
   * Solves TSP, saves Route to database and returns the result.
   */
  async generateRoute(userId: string, orgId: string, stopsInput: RouteStopInput[]) {
    if (!orgId) {
      throw new BadRequestException('User does not belong to any organization.');
    }

    // Verify limit on Free Plan: e.g. 5 routes per month
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
    });

    if (!org) {
      throw new NotFoundException('Organization not found.');
    }

    if (org.plan === 'FREE') {
      // Count routes created by organization this month
      const startOfMonth = new Date();
      startOfMonth.setDate(1);
      startOfMonth.setHours(0, 0, 0, 0);

      const routeCount = await this.prisma.route.count({
        where: {
          organizationId: orgId,
          createdAt: {
            gte: startOfMonth,
          },
        },
      });

      if (routeCount >= 5) {
        throw new BadRequestException(
          'Monthly route limit reached for the Free Plan (Max 5 routes/month). Please upgrade to the Pro Plan for unlimited routing.',
        );
      }
    }

    // 1. Slice input stops to exactly 10 units maximum
    const limitedStops = stopsInput.slice(0, 10);

    // 2. Prepend SEPOG depot as the fixed starting and ending location of the route
    const sepogDepot: RouteStopInput = {
      name: 'SEPOG (Secretaria de Planejamento)',
      address: 'Rua do Rosário, 77 - Centro, Fortaleza - CE',
      lat: -3.7516756,
      lng: -38.5030314,
    };

    const stopsWithDepot = [sepogDepot, ...limitedStops];

    // Solve TSP (keeping SEPOG fixed at index 0)
    const { orderedStops, totalDistance, estimatedTime } =
      this.optimizationService.optimizeRoute(stopsWithDepot);

    // Save Route and Stops
    const savedRoute = await this.prisma.route.create({
      data: {
        organizationId: orgId,
        createdById: userId,
        totalDistance,
        totalTime: estimatedTime,
        stops: {
          create: orderedStops.map((stop, index) => ({
            name: stop.name,
            address: stop.address,
            lat: stop.lat,
            lng: stop.lng,
            order: index,
          })),
        },
      },
      include: {
        stops: {
          orderBy: {
            order: 'asc',
          },
        },
      },
    });

    return savedRoute;
  }

  async getRoutes(orgId: string) {
    return this.prisma.route.findMany({
      where: { organizationId: orgId },
      orderBy: { createdAt: 'desc' },
      include: {
        stops: {
          orderBy: {
            order: 'asc',
          },
        },
      },
    });
  }

  async getRouteById(id: string, orgId: string) {
    const route = await this.prisma.route.findFirst({
      where: { id, organizationId: orgId },
      include: {
        stops: {
          orderBy: {
            order: 'asc',
          },
        },
      },
    });

    if (!route) {
      throw new NotFoundException('Route not found.');
    }

    return route;
  }
}
