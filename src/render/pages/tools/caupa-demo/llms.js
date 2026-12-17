export default function context({ site }) {
  return `# CAUPA Demo

> Interactive 40 kHz UMH-84 v8 phased array simulator and manual Web Serial controller.

- [English](${site.url}/tools/caupa-demo/)
- [简体中文](${site.url}/tools/caupa-demo/zh/)

No site dataset, query parameters or account. Inputs are local. World and trajectory coordinates use mm relative to the transmitter face; exported physical coordinates use µm relative to the mic plane. Path CSV columns: x,y,z,jump. JSON accepts an array of triples. Pressure plots are relative point-source model estimates. A simulated capture is not a device observation.

The WebGPU 3D view samples complex pressure throughout a volume. Drive shows electrical commands. The acoustic model subtracts stored phase trims from drive phase, assuming those trims cancel emitter errors. Successful mirror calibration writes EEPROM automatically; the page reloads trims when the device generation changes. Display controls phase, relative pressure, wave motion and cutaways. Pressure is normalized to the current volume or slice peak. Select an XY, XZ or YZ slice for a plane view and potential gradients. Home resets the camera. F centers the target.

3D detection: Start requests a serial port if needed and emits finite 40 kHz bursts on the selected UMH-84 v8. Twelve orthogonal full-aperture phase masks replace scanning focused beams. A local worker matches measured complex I/Q against spherical transmit and receive paths, rejecting unsupported directions. No empty scene, fixed center microphone or simulated points. Each band estimates usable receivers independently. Three good microphones suffice. At least two must support a detection.

The device-relative frame has its origin at the TX face, +Z outward. F frames the points, 7 shows XY; grid and hover coordinates use mm. Move slowly. The near (0.1–2.15 m) and far (2.15–10 m) slant-range windows update asynchronously. These are acquisition windows, not guaranteed detection distances. Hz counts rolling results, not independent exposures. Each update may replace just one code. Controls reports the time for a full code cycle. Point count is not physical resolution. Motion, ring-down, specular reflections, occlusion, sidelobes and multipath can hide or misplace scatterers. No pose tracking, surface completion or object recognition. Stop freezes the cloud.

Point cloud CSV columns: x_m,y_m,z_m,range_m,contrast_db,origin_us. XYZ and slant range are metres. Contrast is relative to noise and unexplained energy, not SPL. The wrapping uint32 trigger time in microseconds is that of the latest shot in each band's sliding window.

WebMCP: caupa_wave_spacing({speed}) takes sound speed in m/s (200–500) and returns wavelengthMm and spacingMm for a 40 kHz carrier. No agent interface to device commands, files or EEPROM.
`;
}
