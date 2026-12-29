# NinaBot 3D

[English](README.md)

Sitio público oficial y visor 3D interactivo de NinaBot, un altavoz inteligente redondo y compañero de escritorio de hardware abierto (revisión 1.1.2). La cúpula usa un panal hexagonal continuo, con los micrófonos y los LED dentro de las celdas. El conjunto impreso pesa unos 460 g de PLA+ y tarda unas 48,8 h.

**Sitio:** [https://maestrea76.github.io/ninabot-3d/](https://maestrea76.github.io/ninabot-3d/)

![Vista frontal de tres cuartos de NinaBot con la pantalla redonda encendida](assets/renders/hero-front-34.webp)

## Qué incluye el sitio

- Una página de producto oscura con secciones al desplazarse: presentación, un rostro 3D vivo, funciones, galería de la pantalla y notas de hardware.
- Un visor interactivo en three.js: la pantalla redonda ejecuta la interfaz del dispositivo sobre el altavoz montado. Se desliza, se toca y se mantiene sobre el cristal. La órbita libre permite desmontar y montar las once piezas impresas.
- Inglés y español, con un selector de idioma visible. En los ajustes del dispositivo se puede cambiar la interfaz entre español, inglés, portugués y francés.

## Renders

Renders de estudio del hardware montado a 2048×1536, con la pantalla circular mostrando los ojos en vivo:

| Vista | Imagen |
| --- | --- |
| Frontal de tres cuartos | ![Frontal de tres cuartos](assets/renders/hero-front-34.webp) |
| Lateral | ![Lateral](assets/renders/side.webp) |
| Desmontado | ![Conjunto desmontado](assets/renders/exploded.webp) |
| Superior | ![Vista superior](assets/renders/top.webp) |

Para regenerarlos tras un cambio relevante del visor:

```bash
npm install
RENDER_PORT=5173 npm run renders
```

El script es `scripts/generate-renders.mjs`. Abre `render.html` en Chrome sin interfaz, espera a la escena de three.js (`preserveDrawingBuffer`) y escribe PNG, WebP y AVIF en `assets/renders/`. La página usa los archivos AVIF y WebP. Las copias PNG se quedan en el repositorio para el README y la imagen para compartir de 1200×630.

## Componentes

Lista de materiales del hardware v1.1.2. Las cantidades son por altavoz.

### Electrónica

| Componente | Pieza | Cant. | Función |
| --- | --- | ---: | --- |
| Array de micrófonos + MCU | reSpeaker XVF3800 con XIAO ESP32S3 | 1 | 4 micrófonos, cancelación de eco (AEC), palabra de activación, 12 LED, amplificador LM48511 integrado (5 W, 4 Ω) |
| Pantalla redonda | Waveshare ESP32-S3-Touch-LCD-2.1 (2,1", 480×480 IPS, táctil) | 1 | Cara, menús y controles |
| Entrada USB-C | Módulo USB-C PD trigger, 5 V | 1 | Única entrada de alimentación, en la trasera de la cúpula |
| Fuente | Cargador USB-C 5 V / 3 A | 1 | Alimentación externa |
| Diodos Schottky | 1N5822 (3 A / 40 V) | 2 | Uno por rama de cada placa, anti-retorno |
| Bornas de palanca | WAGO 221-413 (3 vías) | 2 | Reparto de 5 V y masa |
| Cable de altavoz | JST PH 2,0 mm, 2 pines | 1 | Del amplificador al woofer y al tweeter |

### Acústica

| Componente | Pieza | Cant. | Función |
| --- | --- | ---: | --- |
| Woofer 2,5" | Dayton Audio ND65-4 (4 Ω, 15 W) | 1 | Medios y graves |
| Radiador pasivo 2" | Dayton Audio DMA58-PR | 1 | Extensión de graves |
| Tweeter 16 mm | Dayton Audio ND16FA-6 (6 Ω, cúpula de seda) | 1 | Agudos |
| Filtro del tweeter | Condensador MKP 3,3 µF 100 V + resistencia 6,8 Ω 5 W | 1 + 1 | Paso alto de primer orden |
| Guata acústica | Guata amortiguante | ~20 g | Dentro de la cámara acústica |

### Juntas y antivibración

| Componente | Pieza | Cant. | Función |
| --- | --- | ---: | --- |
| Tórica de la rosca del ecuador | NBR 70, 165 × 3 mm | 1 | Sella la unión M160 entre cúpula y cámara |
| Tórica de la rosca de la peana | NBR 70, 65 × 3 mm | 1 | Precarga la unión M66 entre cámara y peana |
| Cinta de neopreno | 25 × 2 mm adhesiva, cortada en tiras | 1 rollo (5 m) | Bridas, tabique y cristal de la pantalla |
| Lámina de butilo | 3 mm | 2 × (20 × 11 cm) | Amortiguación de las paredes de la cámara |
| Patas de silicona | Ø10 mm | 4 | Desacoplo de la mesa |

### Piezas impresas (PLA+, sin TPU)

| Pieza | Notas |
| --- | --- |
| Cúpula con panal | Rejilla hexagonal continua; aloja pantalla, micrófonos y USB-C |
| Cámara acústica | Impresa al 100 % de relleno |
| Tabique y bandeja de electrónica | Separa la cámara de la electrónica |
| Peana difusora | Soporte y salida de graves |
| Tuercas de retención | Woofer, radiador pasivo, tweeter, pantalla y placa de micrófonos (5 tuercas) |

Conjunto impreso: unos 460 g de PLA+ y unas 48,8 h de impresión (estimaciones).

## Contenido

- `models/*.glb`: un fichero por pieza, en su posición de montaje, en glTF binario con compresión Meshopt (`EXT_meshopt_compression` + `KHR_mesh_quantization`). Se conserva todo el detalle geométrico. El visor los carga con `GLTFLoader` y `MeshoptDecoder`.
- `models/parts.json`: nombres y descripciones de las piezas en español y en inglés, color y material sugeridos, dirección y distancia de separación, orden de montaje y la posición de la pantalla redonda, de la placa de micrófonos, de los altavoces y de la electrónica.
- `assets/screens/`: capturas de 480×480 de la interfaz de la pantalla redonda.
- `assets/renders/`: renders fijos del modelo 3D con la pantalla encendida.

Las coordenadas siguen el convenio de glTF: Y hacia arriba, el frente hacia +Z, unidades en milímetros.

## Ejecutar en local

```bash
npm install
npm run dev
```

Después abre la URL que imprime Vite (la aplicación se sirve bajo `/ninabot-3d/`).

```bash
npm run build
npm run preview
```

GitHub Pages se publica desde `main` mediante `.github/workflows/pages.yml` con GitHub Actions.

## Licencia

Propietaria. Copyright (c) 2026 Los autores de NinaBot / The NinaBot authors. Todos los derechos reservados. Los modelos 3D se proporcionan únicamente para su visualización. Consulta [LICENSE](LICENSE).
