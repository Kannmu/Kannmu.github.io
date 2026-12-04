// A hit requires all three complete signed coordinates. Hash collisions only
// evict entries, never alias answers. Float64 tags keep exact integers beyond
// the signed 32-bit world, including negative districts. Seed owns the tables.
// Regions are variable-sized; retain hot shared faces as the player travels.
export function regionCache(capacity){
  const map=new Map();return {capacity,get size(){return map.size;},get(key){const v=map.get(key);if(v!==undefined){map.delete(key);map.set(key,v);}return v;},put(key,v){map.delete(key);map.set(key,v);if(map.size>capacity)map.delete(map.keys().next().value);return v;}};
}
export function integerCache(power, ArrayType = Uint16Array, flat=false) {
  const size = 1 << power;
  // Preserve locality in the entire dependency cone. XOR spatial hashes cause
  // needless collisions between nearby corners even with mostly empty tables.
  const xb = flat?Math.ceil(power/2):Math.ceil(power/3), zb = flat?power-xb:Math.floor((power+1)/3), yb = power-xb-zb;
  const xm=(1<<xb)-1, zm=(1<<zb)-1, ym=(1<<yb)-1;
  const xs = new Float64Array(size).fill(NaN), ys = new Float64Array(size), zs = new Float64Array(size);
  const values = new ArrayType(size);
  const slot = (x, y, z) => (x&xm) | ((z&zm)<<xb) | ((y&ym)<<(xb+zb));
  const table = {
    hits: 0, misses: 0, capacity: size,
    get(x, y, z) {
      const i = slot(x, y, z);
      if (xs[i] === x && ys[i] === y && zs[i] === z) { table.hits++; return values[i]; }
      table.misses++; return -1;
    },
    put(x, y, z, value) {
      const i = slot(x, y, z);
      xs[i] = x; ys[i] = y; zs[i] = z; values[i] = value;
      return value;
    },
    memo(fn) {
      return (x, y, z) => {
        const value = table.get(x, y, z);
        return value >= 0 ? value : table.put(x, y, z, fn(x, y, z));
      };
    },
  };
  return table;
}
