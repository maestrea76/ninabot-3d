# NinaBot 3D

[English](README.md)

Modelos 3D preparados para la web del altavoz inteligente NinaBot (hardware v1.1.1), pensados para un visor interactivo en three.js donde se puede girar el altavoz, observarlo y desmontarlo y montarlo pieza a pieza.

Este repositorio solo contiene los recursos de ese visor. El visor en sí todavía no está incluido y GitHub Pages no está activado.

## Contenido

- `models/*.glb`: un fichero por pieza, en su posición de montaje, en glTF binario con compresión Meshopt (`EXT_meshopt_compression` + `KHR_mesh_quantization`). Se conserva todo el detalle geométrico; no se ha simplificado ninguna malla. En three.js se cargan con `GLTFLoader` y `MeshoptDecoder`.
- `models/parts.json`: nombres y descripciones de las piezas en español y en inglés, color y material sugeridos, dirección y distancia de separación para la animación de desmontaje, orden de montaje y la posición de la pantalla redonda (`anchors.screen`), de la placa de micrófonos, de los altavoces y de la electrónica.
- `assets/screens/`: capturas de 480×480 de la interfaz de la pantalla redonda, para mostrarlas en la pantalla del modelo 3D.

Las coordenadas siguen el convenio de glTF: Y hacia arriba, el frente hacia +Z, unidades en milímetros.

## Licencia

Propietaria. Copyright (c) 2026 Los autores de NinaBot / The NinaBot authors. Todos los derechos reservados. Los modelos 3D se proporcionan únicamente para su visualización. Consulta [LICENSE](LICENSE).
