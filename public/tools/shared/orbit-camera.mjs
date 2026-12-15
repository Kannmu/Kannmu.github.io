// Z-up orbit camera. Span is the vertical extent at the pivot, in world units.
// Pixel coordinates are CSS pixels from the top left. The same basis drives
// overlays, unprojection, mesh projection and volume rays.
export class OrbitCamera {
  constructor() {
    this.perspective = true;
    this.reset([0, 0, 0], 1);
  }
  reset(center, span) {
    this.center = [...center];
    this.span = span;
    this.angles(32, 26);
  }
  angles(yaw, pitch) {
    this.yaw = yaw % 360;
    this.pitch = Math.max(-90, Math.min(90, pitch));
    const a = (this.yaw * Math.PI) / 180,
      b = (this.pitch * Math.PI) / 180;
    const x = Math.cos(a),
      y = Math.sin(a),
      c = Math.cos(b),
      s = Math.sin(b);
    this.right = [x, y, 0];
    this.up = [-y * s, x * s, c];
    this.back = [y * c, -x * c, s];
  }
  get convergence() {
    return this.perspective ? 0.46 / this.span : 0;
  }
  coordinates(point) {
    const along = (axis) => axis.reduce((sum, v, i) => sum + v * (point[i] - this.center[i]), 0);
    return [along(this.right), along(this.up), along(this.back)];
  }
  // Snapshot the home pose. Refit on resize without changing the user's orbit or zoom.
  framing(points, margin = 1.15) {
    const slope = this.convergence * this.span;
    const bounds = points.map((point) => {
      const [x, y, z] = this.coordinates(point);
      return [2 * margin * Math.abs(x), 2 * margin * Math.abs(y), slope * z];
    });
    return (w, h) =>
      bounds.reduce((span, [x, y, depth]) => Math.max(span, depth + Math.max((x * h) / w, y)), 0);
  }
  project(point, w, h) {
    const [x, y, z] = this.coordinates(point),
      k = 1 - this.convergence * z;
    if (k <= 0.001) return [NaN, NaN, z];
    return [w / 2 + (x * h) / (k * this.span), h / 2 - (y * h) / (k * this.span), z];
  }
  // Project a world axis at the handle, including perspective away from the pivot.
  axis(point, i, h) {
    const [x, y, z] = this.coordinates(point),
      k = 1 - this.convergence * z;
    if (k <= 0.001) return;
    const slope = (this.convergence * this.back[i]) / k,
      dx = this.right[i] + x * slope,
      dy = -this.up[i] - y * slope,
      norm = Math.hypot(dx, dy);
    if (norm < 0.26) return;
    const unit = (k * this.span) / (h * norm);
    return {
      i,
      dx: dx / norm,
      dy: dy / norm,
      distance(u, v) {
        const d = (u * this.dx + v * this.dy) * unit;
        return d / Math.max(0.1, 1 + d * slope);
      },
    };
  }
  delta(dx, dy, h, z = 0) {
    const unit = (this.span * (1 - this.convergence * z)) / h;
    return this.right.map((v, i) => unit * (dx * v - dy * this.up[i]));
  }
  pan(dx, dy, h) {
    const shift = this.delta(dx, dy, h);
    this.center = this.center.map((v, i) => v - shift[i]);
  }
  zoom(factor, w, h, x = w / 2, y = h / 2) {
    const shift = this.delta(x - w / 2, y - h / 2, h);
    this.center = this.center.map((v, i) => v + shift[i] * (1 - factor));
    this.span *= factor;
  }
}
