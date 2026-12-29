# NinaBot 3D

[Español](README.es.md)

Official public website and interactive 3D viewer for NinaBot, an open, round smart speaker and desk companion (hardware v1.1.2). The dome uses one continuous hexagonal honeycomb, with the microphones and LEDs sitting inside cells. The printed set is about 460 g of PLA+ and about 48.8 h.

**Site:** [https://maestrea76.github.io/ninabot-3d/](https://maestrea76.github.io/ninabot-3d/)

![NinaBot front three-quarter view with the round display lit](assets/renders/hero-front-34.webp)

## What the site includes

- A dark product page with scroll-driven sections: introduction, a live 3D face, features, display gallery, and hardware notes.
- An interactive three.js viewer: the round LCD runs the device interface on the assembled speaker. Swipe, tap, and hold on the glass. Free orbit can explode and assemble the eleven printed parts.
- English and Spanish, with a visible language toggle. The on-device settings screen can switch the interface among Spanish, English, Portuguese, and French.

## Renders

Studio renders of the assembled hardware at 2048×1536, with the circular display showing the live eyes:

| View | Image |
| --- | --- |
| Front three-quarter | ![Front three-quarter](assets/renders/hero-front-34.webp) |
| Side | ![Side](assets/renders/side.webp) |
| Exploded | ![Exploded assembly](assets/renders/exploded.webp) |
| Top | ![Top](assets/renders/top.webp) |

Regenerate them after a production-quality viewer change:

```bash
npm install
RENDER_PORT=5173 npm run renders
```

The script is `scripts/generate-renders.mjs`. It opens `render.html` in headless Chrome, waits for the three.js scene (`preserveDrawingBuffer`), and writes PNG, WebP, and AVIF files under `assets/renders/`. The page uses the AVIF and WebP files. PNG copies stay in the repository for the README and the 1200×630 share image.

## Contents

- `models/*.glb`: one file per part, in assembled position, glTF binary with Meshopt compression (`EXT_meshopt_compression` + `KHR_mesh_quantization`). Full geometric detail is kept. The viewer loads them with `GLTFLoader` and `MeshoptDecoder`.
- `models/parts.json`: part names and descriptions in Spanish and English, suggested colour and material, explode direction and distance, assembly order, and the position of the round display, microphone board, speakers, and electronics.
- `assets/screens/`: 480×480 captures of the round display interface.
- `assets/renders/`: still renders of the 3D model with the display lit.

Coordinates follow the glTF convention: Y up, front facing +Z, units in millimetres.

## Run locally

```bash
npm install
npm run dev
```

Then open the URL printed by Vite (the app is served under `/ninabot-3d/`).

```bash
npm run build
npm run preview
```

GitHub Pages is deployed from `main` by `.github/workflows/pages.yml` using GitHub Actions.

## License

Proprietary. Copyright (c) 2026 Los autores de NinaBot / The NinaBot authors. All rights reserved. The 3D models are provided for viewing only. See [LICENSE](LICENSE).
