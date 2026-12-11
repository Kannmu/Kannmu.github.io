export default function renderPagesToolsKannmuWorldLlmsTxt({ site } = {}) {
  return `# Kannmu World

> Explore a procedural world and calculate sun or moon position.

- [English game](${new URL('/games/kannmu-world/', site.url).href})
- [简体中文](${new URL('/games/kannmu-world/zh/', site.url).href})

No site dataset is published for this game. The world is generated locally. A WebGPU browser is required for the full interactive simulation. A user gesture enables sound; audio is never started by the machine query.

## Human controls and snapshots

Use Enter, Space or the entry button to start roaming. The desktop pointer controls the view. Esc releases it, H toggles the non-modal controls, and clicking the canvas recaptures it. Hold and drag if locking is unavailable. WASD moves, Shift speeds up, Space or E rises, and Q or C descends. On a touch screen, drag to look and use the movement buttons. The drawer controls five landscapes, solar time (0×, 1×, 60×, 600×, 3600×), weather, sound and quality. More → Copy snapshot link stores the selected landscape, clock, location, weather and view in the URL fragment.

## Browser actions

In a browser with WebMCP support: \`kannmu_world_celestial_position({ body, epochMs, latitude, longitude })\` accepts sun or moon and returns angles in radians and distance in AU; phase and illumination are null for the sun.
`;
}
