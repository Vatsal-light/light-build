# light-build
Building tools for light

## Night Run

A 3D police chase game that runs in the browser. One endless London street: the car drives itself flat out, you steer round buses, cabs, roadworks and oncoming traffic while the police try to box you in. Open `index.html` through any static web server (it loads three.js from a CDN, so it needs internet access).

| Key | Action |
|---|---|
| A D or left/right arrows | Steer |
| W or up arrow | Boost |
| S or down arrow | Brake, then reverse |
| Space | Handbrake |
| R / P / M | Restart / pause / sound |

What is in it:

- **Physics** (`js/vehicle.js`): rigid-body cars with a ray-cast spring and damper per wheel, anti-roll bars, slip-angle tyres with a friction circle, impulse collisions.
- **London** (`js/world.js`): a curving road built from recycled 40 m chunks. Terraces, Georgian fronts, shops, phone boxes, pillar boxes, zebra crossings, roadworks, skips, ramps, a river bridge and skyline landmarks.
- **Cars and wreckage** (`js/carmesh.js`): lofted bodies (sports car, saloon, hatchback, SUV, cab, van, double-decker). Panels dent, paint scrapes to bare metal, glass cracks, bumpers, mirrors and wheels come off, wrecks burn and stay on the road.
- **Day and night** (`js/main.js`): a four minute cycle. Sun, sky and fog change, and street lamps, windows and headlights come on at dusk. Rain comes and goes and the road gets wet.
- **Rendering** (`js/post.js`, `js/fx.js`): HDR pipeline with bloom, depth-based motion blur, wet-road reflections, light beams, rain, sparks, smoke, skid marks.
- **Drivers** (`js/ai.js`): lane-keeping traffic in both directions, and police that pace you, then lunge in to ram.
- **Textures** (`js/textures.js`) and **sound** (`js/audio.js`) are generated in code. There are no asset files.

Mumbai and New York maps are planned next.
