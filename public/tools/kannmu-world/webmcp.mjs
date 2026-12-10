import { registerWebMCP, schema } from '../shared/webmcp.mjs';

export function registerActions({ solarPosition, lunarPosition }) {
  registerWebMCP({
    name: 'kannmu_world_celestial_position',
    description: 'Get the approximate sun or moon position used by Kannmu World’s sky for a location and UTC Unix timestamp in milliseconds. Azimuth is clockwise from true north; altitude is above the horizon. Does not start the world or change its controls.',
    inputSchema: schema({
      body: { type: 'string', enum: ['sun', 'moon'] },
      epochMs: { type: 'integer', minimum: -2_208_988_800_000, maximum: 4_133_980_799_999 },
      latitude: { type: 'number', minimum: -90, maximum: 90 },
      longitude: { type: 'number', minimum: -180, maximum: 180 },
    }),
    outputSchema: schema({
      azimuthRadians: { type: 'number' }, altitudeRadians: { type: 'number' },
      distanceAu: { type: 'number' }, intensity: { type: 'number' },
      phaseRadians: { type: ['number', 'null'] }, illumination: { type: ['number', 'null'] },
    }),
    execute({ body, epochMs, latitude, longitude }) {
      const position = (body === 'moon' ? lunarPosition : solarPosition)(epochMs, latitude, longitude);
      return {
        azimuthRadians: position.azimuth, altitudeRadians: position.altitude,
        distanceAu: position.distanceAu, intensity: position.intensity,
        phaseRadians: position.phase ?? null, illumination: position.illumination ?? null,
      };
    },
  });
}
