export default function context({ site }) {
  return `# CAUPA Demo

> Interactive 40 kHz UMH-84 v8 phased array simulator and manual Web Serial controller.

- [English](${site.url}/tools/caupa-demo/)
- [简体中文](${site.url}/tools/caupa-demo/zh/)

No site dataset, query parameters or account. Inputs are local. World and trajectory coordinates use mm relative to the transmitter face; exported physical coordinates use µm relative to the mic plane. Path CSV columns: x,y,z,jump. JSON accepts an array of triples. Pressure plots are relative point-source model estimates. A simulated capture is not a device observation.

The WebGPU 3D view samples complex pressure throughout a volume. Drive shows electrical commands. The acoustic model subtracts stored phase trims from drive phase, assuming those trims cancel emitter errors. Successful mirror calibration writes EEPROM automatically; the page reloads trims when the device generation changes. Display controls phase, relative pressure, wave motion and cutaways. Pressure is normalized to the current volume or slice peak. Select an XY, XZ or YZ slice for a plane view and potential gradients. Home resets the camera. F centers the target.

3D detection is separate from the pressure model. Start emits timed bursts on the selected real array. The display rolls through 7, 19, 37 (default) or 127 beams, not simultaneous frames. Default range: 3.6–6.5 m. Static refinement interleaves range gates and averages repeated contrasts over up to four sweeps. Disable for motion. Sampling interval is not accuracy. Up to four peaks per beam must pass a two-receiver contrast test. Coordinates assume the transmit direction; multipath and sidelobes can produce false points. No return means unknown, not free space. Stop freezes the latest scan. Point cloud CSV columns: x_m,y_m,z_m,range_m,contrast_db,origin_us. XYZ is in metres relative to the transmitter face, +Z outward. Contrast is the second-highest receiver power ratio to its gate median in dB, not calibrated SPL. The peak gate's trigger time is a wrapping uint32 in microseconds.

WebMCP: caupa_wave_spacing({speed}) takes sound speed in m/s (200–500) and returns wavelengthMm and spacingMm for a 40 kHz carrier. No agent interface to device commands, files or EEPROM.
`;
}
