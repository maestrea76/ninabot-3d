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

## Components

Bill of materials for hardware v1.1.2. Quantities are per speaker.

### Electronics

| Component | Part | Qty | Role |
| --- | --- | ---: | --- |
| Microphone array + MCU | reSpeaker XVF3800 with XIAO ESP32S3 | 1 | 4 microphones, echo cancellation (AEC), wake word, 12 LEDs, built-in LM48511 amplifier (5 W, 4 Ω) |
| Round display | Waveshare ESP32-S3-Touch-LCD-2.1 (2.1", 480×480 IPS, touch) | 1 | Face, menus and controls |
| USB-C input | USB-C PD trigger module, 5 V | 1 | Single power input at the back of the dome |
| Power supply | USB-C charger, 5 V / 3 A | 1 | External supply |
| Schottky diodes | 1N5822 (3 A / 40 V) | 2 | One per board branch, anti-backfeed |
| Lever connectors | WAGO 221-413 (3-way) | 2 | 5 V and ground distribution |
| Speaker cable | JST PH 2.0 mm, 2-pin | 1 | Amplifier to woofer and tweeter |

### Acoustics

| Component | Part | Qty | Role |
| --- | --- | ---: | --- |
| Woofer 2.5" | Dayton Audio ND65-4 (4 Ω, 15 W) | 1 | Mid and bass |
| Passive radiator 2" | Dayton Audio DMA58-PR | 1 | Bass extension |
| Tweeter 16 mm | Dayton Audio ND16FA-6 (6 Ω, silk dome) | 1 | Treble |
| Tweeter filter | MKP capacitor 3.3 µF 100 V + resistor 6.8 Ω 5 W | 1 + 1 | First-order high-pass crossover |
| Acoustic wadding | Damping wadding | ~20 g | Inside the acoustic chamber |

### Seals and vibration control

| Component | Part | Qty | Role |
| --- | --- | ---: | --- |
| O-ring, equator thread | NBR 70, 165 × 3 mm | 1 | Seals the M160 joint between dome and chamber |
| O-ring, base thread | NBR 70, 65 × 3 mm | 1 | Preloads the M66 joint between chamber and base |
| Neoprene tape | 25 × 2 mm adhesive, cut into strips | 1 roll (5 m) | Flanges, bulkhead and display glass |
| Butyl damping sheet | 3 mm | 2 × (20 × 11 cm) | Chamber wall damping |
| Silicone feet | Ø10 mm | 4 | Decoupling from the desk |

### Printed parts (PLA+, no TPU)

| Part | Notes |
| --- | --- |
| Honeycomb dome | Continuous hexagonal grille, holds display, microphones and USB-C |
| Acoustic chamber | Printed at 100 % infill |
| Bulkhead and electronics tray | Separates the chamber from the electronics |
| Diffuser base | Stand and bass outlet |
| Retaining rings | Woofer, passive radiator, tweeter, display and microphone board (5 rings) |

Total printed set: about 460 g of PLA+ and about 48.8 h of printing (estimates).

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
