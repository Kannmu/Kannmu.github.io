export default function renderPagesToolsKannmuWorldLlmsTxt({ site } = {}) {
  return `# Kannmu World

> Explore a procedural world and calculate sun or moon position.

- [English game](${new URL('/games/kannmu-world/', site.url).href})
- [简体中文](${new URL('/games/kannmu-world/zh/', site.url).href})

No site dataset is published for this game. The world is generated locally in a browser with WebGPU support. Sound starts after an action by the player. Machine queries leave audio alone.

## Human controls and snapshots

Press Enter or Space, or click **Enter the world**. On a desktop, use WASD to move, hold Shift to move faster, press Space or E to rise, and press Q or C to descend. Press Esc to free the pointer, or click the scene to lock it again. If pointer lock is unavailable, hold and drag to look around. On a touch screen, drag to look and hold the movement buttons to move.

Press H to show or hide the controls. The panel includes five landscapes, solar time, weather, sound and quality. **Time speed** has five rates: 0×, 1×, 60×, 600× and 3600×. Under **More**, click **Copy snapshot link** to save the landscape, clock, location, weather and view in the URL fragment. To share a view with the clock stopped, first set **Time speed** to **Pause** (0×).

## Browser actions

In a browser with WebMCP support, \`kannmu_world_celestial_position({ body, epochMs, latitude, longitude })\` accepts sun or moon. It returns angles in radians and distance in AU. Phase and illumination are null for the sun.
`;
}
