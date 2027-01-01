export default function context({ site }) {
  return `# CAUPA Demo

> Simulate an UMH-84 v8 phased array in the browser, or control a connected board manually over Web Serial.

* [English](${site.url}/tools/caupa-demo/)
* [简体中文](${site.url}/tools/caupa-demo/zh/)

The tool has no site dataset, query parameters or account. Inputs stay on the device running the browser. World and trajectory coordinates are in mm relative to the transmitter face. Exported physical coordinates are in µm relative to the mic plane. Path CSV columns: x,y,z,jump. JSON accepts an array of triples. Pressure plots show relative estimates from a point-source model. Captures marked as simulated contain no measurements from the board.

## Carrier and calibration

The simulator starts at 40 kHz. On connection the page reads DESCRIBE and, on supported firmware, RES_STATUS. Calibrate frequency emits ultrasound for about 90 seconds. Keep a flat reflector parallel to the array, about 100 mm away. A verified echo peak from 36 to 44 kHz is saved in EEPROM separately from the channel trims. Rendering, transmit timing, envelope rates and ultrasonic sensing use the board's carrier. Boards need matching carriers to work together.

The Drive layer shows electrical commands. The acoustic model subtracts stored phase trims from the drive phase and assumes those trims cancel emitter errors. A successful mirror calibration writes the trims to EEPROM automatically. The page reads the trims again when the device generation changes. Qualified RX lists the receivers reported as passing the firmware echo screen. The list does not count the installed microphones. A failed echo screen leaves the saved trims in place. After a reset, check the EEPROM generation read from the board; the old progress bar cannot confirm what was loaded.

## View the field

The 3D view uses WebGPU to sample complex pressure throughout a volume. Use Display to show phase, relative pressure, slow wave motion or a cutaway. The pressure scale uses the peak of the current volume or slice as its reference. Select XY, XZ or YZ to see a plane view and potential gradients. Home resets the camera. F centres the target.

## Acoustic tweezers

Use one upward-facing array. The default centre is [0,0,45] mm; the target can move within a lateral radius of 22 mm and a height from 28 to 60 mm. Catch emits alternating order ±2 vortices. Lock switches to ±1 or a four-slot vortex/bottle cycle at 500, 800 (default) or 1000 slots/s. Run path approaches the start within the speed and acceleration limits. Pen lifts turn off the LEDs while motion continues. Return to hover keeps emitting. Release requests STOP. The volume can show RMS pressure and the slices can show the mean of the per-slot potentials. A pressure null alone cannot identify a measured equilibrium.

## Acoustic Zoom

The transmitters stay off. Acoustic Zoom plays a live beam from four synchronized microphones. Update the MCU and FPGA to enable 40 kHz PCM capture. Set Headphone volume low before starting, face the array toward the source, then set Azimuth and Elevation. Noise reduction (0 to 100%) controls interference cancellation and spectral filtering. To use Learn background, keep the source quiet during the 1.5 seconds it measures background power. Steering or stopping clears that measurement. Input gain (0 to 84 dB) sets digital amplitude gain before peak and RMS limiting. The limiter readout shows gain reduction and cannot be used to read SNR. Stop or Esc ends playback and capture.

## 3D detection

Start requests a serial port if needed and emits finite ultrasound bursts on the selected UMH-84 v8. Twelve orthogonal phase masks use the full aperture without scanning focused beams. A local worker matches measured complex I/Q against spherical transmit and receive paths, rejecting directions without enough signal support. The process needs no empty scene or fixed centre microphone and displays no simulated points. Each band estimates usable receivers independently. Three good microphones suffice, and at least two must support each detection.

The device-relative frame has its origin at the TX face, with +Z pointing outward. F frames the points and 7 shows XY. Grid and hover coordinates are in mm. Move slowly. The near (0.1 to 2.15 m) and far (2.15 to 10 m) slant-range windows update at different times. The ranges specify where the tool looks for echoes; detections anywhere in those windows depend on the signal. Hz counts rolling results, and each update may replace just one code. Controls shows the time for a full code cycle. The point count does not measure resolution. Motion, ring-down, specular reflections, occlusion, sidelobes and multipath can hide or misplace scatterers. The tool has no pose tracking, surface completion or object recognition. Stop freezes the cloud.

Point cloud CSV columns: x_m,y_m,z_m,range_m,contrast_db,origin_us. XYZ and slant range are in metres. Contrast is relative to noise and unexplained energy; it gives no calibrated SPL. The wrapping uint32 trigger time is in microseconds and gives the time of the latest shot in that band's sliding window.

## WebMCP

caupa_wave_spacing({speed, carrierHz?}) takes sound speed in m/s (200 to 500). It returns wavelengthMm and spacingMm for the selected carrier, or for the specified integer frequency (36000 to 44000 Hz). The action has no access to device commands, files or EEPROM.
`;
}
