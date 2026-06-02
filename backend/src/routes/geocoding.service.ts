import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class GeocodingService {
  private readonly logger = new Logger(GeocodingService.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Cleans address strings by removing typical spreadsheet noise like ", DE 1" and raw zip codes.
   */
  private cleanAddress(address: string): string {
    let query = address;
    
    // Remove "DE [number]" or "de [number]"
    query = query.replace(/,\s*de\s*\d+\b/gi, '');
    query = query.replace(/-\s*de\s*\d+\b/gi, '');
    query = query.replace(/\bde\s*\d+\b/gi, '');
    
    // Remove zip codes (8 digits or 5+3 digits)
    query = query.replace(/\b\d{8}\b/g, '');
    query = query.replace(/\b\d{5}-\d{3}\b/g, '');
    
    // Replace hyphens with commas for better Nominatim parsing
    query = query.replace(/\s*-\s*/g, ', ');
    
    // Clean double commas and duplicate spacing
    query = query.replace(/,\s*,+/g, ',');
    query = query.replace(/\s+/g, ' ');
    
    return query.trim();
  }

  /**
   * Performs progressive queries to Nominatim, stripping detail numbers if the exact match fails.
   */
  private async tryNominatimGeocode(query: string): Promise<{ lat: number; lng: number } | null> {
    // Attempt 1: Full Query (with number / S/N)
    let coords = await this.fetchNominatim(query);
    if (coords) return coords;

    // Attempt 2: Strip number or S/N to find the street segment
    let simplified = query.replace(/,\s*\d+\b/g, '');
    simplified = simplified.replace(/,\s*s\/n\b/gi, '');
    if (simplified !== query) {
      this.logger.log(`Retrying geocoding without street number: "${simplified}"`);
      coords = await this.fetchNominatim(simplified);
      if (coords) return coords;
    }

    // Attempt 3: Try just the street name + city bounds
    const parts = query.split(',');
    if (parts.length >= 3) {
      const streetAndCity = `${parts[0].trim()}, Fortaleza, CE, Brazil`;
      this.logger.log(`Retrying geocoding with street and city only: "${streetAndCity}"`);
      coords = await this.fetchNominatim(streetAndCity);
      if (coords) return coords;
    }

    return null;
  }

  private async fetchNominatim(query: string): Promise<{ lat: number; lng: number } | null> {
    // We sleep 1.2 seconds to respect Nominatim's strict 1 request/sec rate limit
    await new Promise((resolve) => setTimeout(resolve, 1200));

    try {
      const response = await axios.get(
        'https://nominatim.openstreetmap.org/search',
        {
          params: {
            q: query,
            format: 'json',
            limit: 1,
            countrycodes: 'br',
            viewbox: '-38.65,-3.89,-38.40,-3.68',
          },
          headers: {
            'User-Agent': 'RoutifySaaSRouteOptimizer/1.0',
          },
        },
      );

      if (response.data && response.data.length > 0) {
        const result = response.data[0];
        return {
          lat: parseFloat(result.lat),
          lng: parseFloat(result.lon),
        };
      }
    } catch (err: any) {
      this.logger.error(`Nominatim API request failed for "${query}": ${err.message}`);
    }
    return null;
  }

  async geocodeAddress(address: string): Promise<{ lat: number; lng: number }> {
    const cleanedAddress = this.cleanAddress(address);
    const normalized = cleanedAddress.toLowerCase();

    // 1. Check local cache database
    const cached = await this.prisma.geocodeCache.findUnique({
      where: { address: normalized },
    });

    if (cached) {
      return { lat: cached.lat, lng: cached.lng };
    }

    // Expand standard Brazilian abbreviations for OpenStreetMap Nominatim
    let queryAddress = cleanedAddress;
    queryAddress = queryAddress.replace(/\bmns\b/gi, 'Monsenhor');
    queryAddress = queryAddress.replace(/\bpe\b/gi, 'Padre');
    queryAddress = queryAddress.replace(/\bcnso\b/gi, 'Conselheiro');
    queryAddress = queryAddress.replace(/\bprof\b/gi, 'Professor');
    queryAddress = queryAddress.replace(/\bmaj\b/gi, 'Major');
    queryAddress = queryAddress.replace(/\bcor\b/gi, 'Coronel');
    queryAddress = queryAddress.replace(/\bdes\b/gi, 'Desembargador');
    queryAddress = queryAddress.replace(/\bdesemb\b/gi, 'Desembargador');
    queryAddress = queryAddress.replace(/\bsen\b/gi, 'Senador');
    queryAddress = queryAddress.replace(/\bgov\b/gi, 'Governador');
    queryAddress = queryAddress.replace(/\balm\b/gi, 'Almirante');

    // 2. Try OpenStreetMap Nominatim API with progressive fallbacks
    const coordinates = await this.tryNominatimGeocode(queryAddress);
    if (coordinates) {
      this.logger.log(`Successfully geocoded "${queryAddress}" via Nominatim: ${coordinates.lat}, ${coordinates.lng}`);

      // Cache in database
      await this.prisma.geocodeCache.create({
        data: {
          address: normalized,
          lat: coordinates.lat,
          lng: coordinates.lng,
        },
      });

      return coordinates;
    }

    // 3. Fallback: Try Google Maps API if configured
    const apiKey = process.env.GOOGLE_MAPS_API_KEY;
    if (apiKey && apiKey !== 'YOUR_API_KEY' && apiKey !== 'YOUR_GOOGLE_MAPS_API_KEY') {
      try {
        const response = await axios.get(
          'https://maps.googleapis.com/maps/api/geocode/json',
          {
            params: {
              address: queryAddress,
              key: apiKey,
            },
          },
        );

        if (response.data.status === 'OK' && response.data.results.length > 0) {
          const location = response.data.results[0].geometry.location;
          const coords = { lat: location.lat, lng: location.lng };

          // Cache in database
          await this.prisma.geocodeCache.create({
            data: {
              address: normalized,
              lat: coords.lat,
              lng: coords.lng,
            },
          });

          return coords;
        }
      } catch (err: any) {
        this.logger.error(`Google Geocoding fallback failed: ${err.message}`);
      }
    }

    // 4. Mock Geocoding fallback: Deterministic coordinates within Fortaleza, CE (on land)
    let hash = 0;
    for (let i = 0; i < normalized.length; i++) {
      hash = normalized.charCodeAt(i) + ((hash << 5) - hash);
    }

    const latOffset = ((Math.abs(hash) % 1000) / 1000) * 0.06;
    const lngOffset = ((Math.abs(hash >> 3) % 1000) / 1000) * 0.12;

    const lat = -3.74 - latOffset;
    const lng = -38.58 + lngOffset;

    await this.prisma.geocodeCache.create({
      data: {
        address: normalized,
        lat,
        lng,
      },
    }).catch(() => {});

    return { lat, lng };
  }
}
