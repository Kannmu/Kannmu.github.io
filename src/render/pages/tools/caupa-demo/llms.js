export default function context({ site }) {
  return `# CAUPA Demo

> Interactive UMH-84 v8 phased array simulator and manual Web Serial controller.

- [English](${site.url}/tools/caupa-demo/)
- [简体中文](${site.url}/tools/caupa-demo/zh/)

No site dataset, query parameters or account. Inputs are local. World and trajectory coordinates use mm relative to the transmitter face; exported physical coordinates use µm relative to the mic plane. Path CSV columns: x,y,z,jump. JSON accepts an array of triples. Pressure plots are relative point-source model estimates. A simulated capture is not a device observation.

The default simulation carrier is 40 kHz. Connecting reads DESCRIBE and, on supported firmware, RES_STATUS. Calibrate frequency emits ultrasound for about 90 seconds; keep a flat reflector parallel about 100 mm away. A verified 36–44 kHz echo peak is stored in EEPROM separately from channel trims. The page uses the board carrier for rendering, timing, envelope rates and sensing. Joint operation requires matching carriers.

The WebGPU 3D view samples complex pressure throughout a volume. Drive shows electrical commands. The acoustic model subtracts stored phase trims from drive phase, assuming those trims cancel emitter errors. Successful mirror calibration writes EEPROM automatically; the page reloads trims when the device generation changes. Qualified RX lists receivers that passed the firmware echo screen when reported, not installed microphones. A failed echo screen does not replace the saved trims. After reset check the loaded EEPROM generation, not the previous progress bar. Display controls phase, relative pressure, wave motion and cutaways. Pressure is normalized to the current volume or slice peak. Select an XY, XZ or YZ slice for a plane view and potential gradients. Home resets the camera. F centers the target.

Acoustic tweezers: one upward array, center [0,0,45] mm, lateral radius up to 22 mm, height 28–60 mm. Catch emits alternating order ±2 vortices. Lock switches to ±1 or a four-slot vortex/bottle cycle at 500, 800 (default) or 1000 slots/s. Run path approaches the start under speed and acceleration limits. Pen lifts blank the LEDs without skipping motion. Return to hover keeps emitting; Release requests STOP. The volume can show RMS pressure and the slices can show the mean of per-slot potentials. A pressure null is not a measured equilibrium.

Active vibrometry starts a continuous focused carrier with maximum drive by default (128/128, master 255, calibration applied). Use Controls to lower the level or choose one receiver. Distance sets the axial focus from 0.5 to 10 m. Continuous I/Q playback uses no echo screening, range gate or noise gate. Local 120–3600 Hz playback includes background noise and multipath. The gain slider controls playback alone. No verified speech recovery range or sensitivity advantage. Stop or Esc ends playback and requests shutdown.

3D detection: Start requests a serial port if needed and emits finite ultrasound bursts on the selected UMH-84 v8. Twelve orthogonal full-aperture phase masks replace scanning focused beams. A local worker matches measured complex I/Q against spherical transmit and receive paths, rejecting unsupported directions. No empty scene, fixed center microphone or simulated points. Each band estimates usable receivers independently. Three good microphones suffice. At least two must support a detection.

The device-relative frame has its origin at the TX face, +Z outward. F frames the points, 7 shows XY; grid and hover coordinates use mm. Move slowly. The near (0.1–2.15 m) and far (2.15–10 m) slant-range windows update asynchronously. These are acquisition windows, not guaranteed detection distances. Hz counts rolling results, not independent exposures. Each update may replace just one code. Controls reports the time for a full code cycle. Point count is not physical resolution. Motion, ring-down, specular reflections, occlusion, sidelobes and multipath can hide or misplace scatterers. No pose tracking, surface completion or object recognition. Stop freezes the cloud.

Point cloud CSV columns: x_m,y_m,z_m,range_m,contrast_db,origin_us. XYZ and slant range are metres. Contrast is relative to noise and unexplained energy, not SPL. The wrapping uint32 trigger time in microseconds is that of the latest shot in each band's sliding window.

WebMCP: caupa_wave_spacing({speed, carrierHz?}) takes sound speed in m/s (200–500) and returns wavelengthMm and spacingMm for the selected carrier or an explicit integer frequency (36000–44000 Hz). No agent interface to device commands, files or EEPROM.
`;
}
