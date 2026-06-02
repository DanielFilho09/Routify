import { Injectable } from '@nestjs/common';

export interface RouteStopInput {
  name: string;
  address: string;
  lat: number;
  lng: number;
}

@Injectable()
export class OptimizationService {
  /**
   * Calculates distance in kilometers between two coordinates using the Haversine formula.
   */
  getDistance(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const R = 6371; // Earth's radius in km
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLng = ((lng2 - lng1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  /**
   * Optimizes the input list of stops using Nearest Neighbor and 2-opt.
   */
  optimizeRoute(stops: RouteStopInput[]): {
    orderedStops: RouteStopInput[];
    totalDistance: number;
    estimatedTime: number; // in minutes
  } {
    if (stops.length <= 1) {
      return {
        orderedStops: stops,
        totalDistance: 0,
        estimatedTime: 0,
      };
    }

    // 1. Initial solution using Nearest Neighbor starting from first stop
    let route = this.solveNearestNeighbor(stops, 0);

    // 2. Refinement using 2-opt
    route = this.solve2Opt(route);

    // 3. Compute final metrics
    const totalDistance = this.calculateTotalDistance(route);

    // Average speed in urban areas: 30 km/h
    // 5 minutes service/unloading buffer per stop
    const travelTimeMinutes = (totalDistance / 30) * 60;
    const serviceTimeMinutes = stops.length * 5;
    const estimatedTime = Math.round(travelTimeMinutes + serviceTimeMinutes);

    return {
      orderedStops: route,
      totalDistance: Math.round(totalDistance * 100) / 100, // round to 2 decimals
      estimatedTime,
    };
  }

  private solveNearestNeighbor(stops: RouteStopInput[], startIndex = 0): RouteStopInput[] {
    const unvisited = [...stops];
    const route: RouteStopInput[] = [];

    let current = unvisited.splice(startIndex, 1)[0];
    route.push(current);

    while (unvisited.length > 0) {
      let nearestIndex = 0;
      let minDistance = Infinity;

      for (let i = 0; i < unvisited.length; i++) {
        const dist = this.getDistance(
          current.lat,
          current.lng,
          unvisited[i].lat,
          unvisited[i].lng,
        );
        if (dist < minDistance) {
          minDistance = dist;
          nearestIndex = i;
        }
      }

      current = unvisited.splice(nearestIndex, 1)[0];
      route.push(current);
    }

    return route;
  }

  private solve2Opt(route: RouteStopInput[]): RouteStopInput[] {
    if (route.length < 4) return route;

    let bestRoute = [...route];
    let bestDist = this.calculateTotalDistance(bestRoute);
    let improved = true;
    let iterations = 0;
    const maxIterations = 1000;

    while (improved && iterations < maxIterations) {
      improved = false;
      iterations++;

      for (let i = 1; i < bestRoute.length - 1; i++) {
        for (let j = i + 1; j < bestRoute.length; j++) {
          const newRoute = this.twoOptSwap(bestRoute, i, j);
          const newDist = this.calculateTotalDistance(newRoute);

          if (newDist < bestDist) {
            bestRoute = newRoute;
            bestDist = newDist;
            improved = true;
            break; // Restart loop on improved route
          }
        }
        if (improved) break;
      }
    }

    return bestRoute;
  }

  private twoOptSwap(route: RouteStopInput[], i: number, j: number): RouteStopInput[] {
    const newRoute = [...route];
    let start = i;
    let end = j;
    while (start < end) {
      const temp = newRoute[start];
      newRoute[start] = newRoute[end];
      newRoute[end] = temp;
      start++;
      end--;
    }
    return newRoute;
  }

  private calculateTotalDistance(route: RouteStopInput[]): number {
    let dist = 0;
    for (let i = 0; i < route.length - 1; i++) {
      dist += this.getDistance(
        route[i].lat,
        route[i].lng,
        route[i + 1].lat,
        route[i + 1].lng,
      );
    }
    // Return back to starting point to make it a loop
    dist += this.getDistance(
      route[route.length - 1].lat,
      route[route.length - 1].lng,
      route[0].lat,
      route[0].lng,
    );
    return dist;
  }
}
