export const BRIDGE_FLOOR_STRIDE = 10;

// One rectangle in span space. Samples retain the true slope at diagonal
// approaches, including where the deck meets the horizontal stone piers.
export function bridgeFloor(data, i, x, z, radius = 0) {
  const u = x - data[i], v = z - data[i + 2];
  const dx = data[i + 3], dz = data[i + 4], length = data[i + 5], half = data[i + 6];
  const along = u * dx + v * dz, across = -u * dz + v * dx;
  const da = Math.max(0, -along, along - length), db = Math.max(0, Math.abs(across) - half);
  if (da * da + db * db > radius * radius) return undefined;
  const shoulder = data[i + 7], span = length - 2 * shoulder;
  const fraction = span > 0 ? Math.max(0, Math.min(1, (along - shoulder) / span)) : 0;
  return data[i + 1] + fraction * data[i + 8];
}

export function* bridgeFloors(land, x, z, radius = 0) {
  for (const chunk of land.bridgeChunks) {
    const ox = chunk.bridgeOrigin[0], oy = chunk.bridgeOrigin[1], oz = chunk.bridgeOrigin[2];
    const records = chunk.bridgeFloors;
    for (let i = 0; i < records.length; i += BRIDGE_FLOOR_STRIDE) {
      const y = bridgeFloor(records, i, x - ox, z - oz, radius);
      if (y !== undefined) yield [y + oy, records[i + 9]];
    }
  }
}
