export default function context({ site }) {
  return `# CAUPA Demo

> Interactive 40 kHz UMH-84 v8 phased array simulator and manual Web Serial controller.

- [English](${site.url}/tools/caupa-demo/)
- [简体中文](${site.url}/tools/caupa-demo/zh/)

No site dataset, query parameters or account. Inputs are local. World and trajectory coordinates use mm relative to the transmitter face; exported physical coordinates use µm relative to the mic plane. Path CSV columns: x,y,z,jump. JSON accepts an array of triples. Pressure plots are relative point-source model estimates. A simulated capture is not a device observation.

The WebGPU 3D view samples complex pressure throughout a volume. Drive shows electrical commands. The acoustic model subtracts stored phase trims from drive phase, assuming those trims cancel emitter errors. Successful mirror calibration writes EEPROM automatically; the page reloads trims when the device generation changes. Display controls phase, relative pressure, wave motion and cutaways. Pressure is normalized to the current volume or slice peak. Select an XY, XZ or YZ slice for a plane view and potential gradients. Home resets the camera. F centers the target.

3D detection uses real four-mic I/Q samples. Start emits timed bursts on one array. Detail defaults to 1.4–2.1 m and 19 beams. Close detail (0.1–0.5 m) and Motion (0.1–1.1 m) require three initial sweeps without the target for background subtraction. Survey covers 0.5–6.5 m. Far covers 3.6–6.5 m. Custom windows span at least 0.2 m within 0.1–10 m. The selected window does not guarantee detection at either limit.

Coherent imaging jointly reconstructs a stationary scene across one sweep with spherical propagation and sparse complex inversion. At least two receivers must support a range gate. For motion disable coherent imaging to refresh each beam independently. When the central and two peripheral receivers have strong echoes, their phase differences refine the direction within the main lobe. Hz measures complete image updates or sweeps. Reconstructed cells can share the same echo. Sampling interval and point count do not establish resolution. Specular reflections, motion, sidelobes and multipath can cause missed or false returns. Stop freezes the cloud. Display can isolate a slant-range layer.

Point cloud CSV exports visible returns as x_m,y_m,z_m,range_m,contrast_db,origin_us. XYZ is in metres relative to the transmitter face, +Z outward. Contrast uses the recovered amplitude relative to noise for coherent imaging and the second-highest receiver power ratio for single beams. The wrapping uint32 trigger time in microseconds refers to the individual shot or the last shot of a coherent sweep.

WebMCP: caupa_wave_spacing({speed}) takes sound speed in m/s (200–500) and returns wavelengthMm and spacingMm for a 40 kHz carrier. No agent interface to device commands, files or EEPROM.
`;
}
