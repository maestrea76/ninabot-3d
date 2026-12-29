# NinaBot 3D

[Español](README.es.md)

Web-ready 3D models of the NinaBot smart speaker (hardware v1.1.1), prepared for an interactive three.js viewer where the speaker can be rotated, inspected and taken apart and put back together piece by piece.

This repository only holds the assets for that viewer. The viewer itself is not included yet, and GitHub Pages is not enabled.

## Contents

- `models/*.glb`: one file per part, in assembled position, glTF binary with Meshopt compression (`EXT_meshopt_compression` + `KHR_mesh_quantization`). Full geometric detail is kept; nothing was decimated. In three.js, load them with `GLTFLoader` and `MeshoptDecoder`.
- `models/parts.json`: part names and descriptions in Spanish and English, suggested colour and material, explode direction and distance for the disassembly animation, assembly order, and the position of the round display (`anchors.screen`), the microphone board, the speakers and the electronics.
- `assets/screens/`: 480×480 captures of the round display interface, to be shown on the screen of the 3D model.

Coordinates follow the glTF convention: Y up, front facing +Z, units in millimetres.

## License

Proprietary. Copyright (c) 2026 Los autores de NinaBot / The NinaBot authors. All rights reserved. The 3D models are provided for viewing only. See [LICENSE](LICENSE).
