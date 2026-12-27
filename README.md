# light-build
Building tools for light

## Night Run

A 3D police chase game that runs in the browser. Open `index.html` through any static web server (it loads three.js from a CDN, so it needs internet access).

| Key | Action |
|---|---|
| W A S D or arrow keys | Drive |
| Space | Handbrake |
| R / P / M | Restart / pause / sound |

What is in it:

- **Physics** (`js/vehicle.js`): rigid-body cars with a ray-cast spring and damper per wheel, anti-roll bars, slip-angle tyres with a friction circle, impulse collisions.
- **City** (`js/world.js`): 10 by 10 block grid, kerbs, jump mounds, breakable street lamps, neon signs.
- **Rendering** (`js/post.js`, `js/fx.js`): HDR pipeline with bloom, depth-based motion blur, wet-road planar reflections, volumetric light cones, rain, sparks, tyre smoke, skid marks.
- **Pursuit** (`js/ai.js`): police cars route through the street grid, flank and ram. Heat rises over time and brings more units and a helicopter.
- **Textures** (`js/textures.js`) and **sound** (`js/audio.js`) are generated in code. There are no asset files.
