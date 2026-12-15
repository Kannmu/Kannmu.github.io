export default function context({ site }) {
  return `# CAUPA Demo

> Interactive 40 kHz UMH-84 v8 phased array simulator and manual Web Serial controller.

- [English](${site.url}/tools/caupa-demo/)
- [简体中文](${site.url}/tools/caupa-demo/zh/)

No site dataset, query parameters or account. Inputs are local. World and trajectory coordinates use mm relative to the transmitter face; exported physical coordinates use µm relative to the mic plane. Path CSV columns: x,y,z,jump. JSON accepts an array of triples. Pressure plots are relative point-source model estimates. A simulated capture is not a device observation.

The default 3D view samples complex pressure throughout a volume. Display controls phase, relative pressure, wave motion and cutaways. Pressure is normalized to the current volume or slice peak. Select XY, XZ, YZ or an oblique slice for a plane view and potential gradients. Home resets the camera. F centers the target.

WebMCP: caupa_wave_spacing({speed}) takes sound speed in m/s (200–500) and returns wavelengthMm and spacingMm for a 40 kHz carrier. Device commands, file access and EEPROM writes are manual only.
`;
}
