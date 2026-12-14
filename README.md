# MapaCyberseguridad

Globo 3D interactivo con **1.547 incidentes de ciberseguridad de 2026** (83 países), clasificados en cuatro niveles de criticidad y con el efecto dominó de las cascadas dibujado como arcos animados.

Estética SOC + holográfica: globo WebGL (Three.js) con atmósfera Fresnel, grilla cartográfica, continentes de 2.517 puntos luminosos más contornos de costa, anillo orbital y marcadores instanciados (60 FPS).

## Stack

- Vite + React 19 + TypeScript (strict)
- Three.js (`three` + `@types/three`)
- Vitest

## Comandos

```bash
npm install     # dependencias
npm run dev     # servidor de desarrollo
npm test        # tests unitarios (Vitest)
npm run build   # tsc -b && vite build  → dist/
npm run preview # sirve dist/ localmente
```

## Uso

| Acción | Cómo |
| --- | --- |
| Girar / zoom | Arrastrar / rueda o pellizco. El giro automático se pausa al arrastrar |
| Ver un incidente | Pasar el cursor (tooltip) o hacer clic (vuelo de cámara + ventana de detalle) |
| Filtrar por Tier | Botones T1–T4 del dock inferior |
| Cascadas | **Solo cascadas** y **Agrupar cascadas** (oculta las víctimas cuyo origen ya está visible) |
| Tríada CIA | Chips Confidencialidad / Integridad / Disponibilidad / OT·Físico |
| Cámara | Global, LatAm / AR, EE. UU., Europa, Asia-Pacífico |
| Búsqueda | Campo superior: organización, país, ubicación, sector o vector (sin distinguir acentos) |
| Casos insignia | Los 12 casos destacados del dataset |
| Cerrar | `Esc` cierra el modal, el detalle y el panel de insignia (en ese orden) |

### Tiers

| Tier | Color | Puntaje | Marcador |
| --- | --- | --- | --- |
| 1 · Crítico | `#ff3b5c` | ≥ 7 | Columna alta, cabeza brillante y anillo pulsante |
| 2 · Alto | `#fbbf24` | 4–6 | Columna media |
| 3 · Medio | `#2dd4bf` | 2–3 | Nodo compacto |
| 4 · Bajo | `#64748b` | ≤ 1 | Micropunto tenue |

> **Sesgo de cobertura:** cerca del 66 % de los incidentes cae entre octubre y diciembre porque la fuente documenta mejor lo reciente. No es una tendencia temporal. Por eso existe **Agrupar cascadas**: un único ransomware sobre un proveedor compartido (p. ej. Program Consultores S.A.) genera decenas de entradas en Argentina. Más detalle en el botón *Metodología* de la app.

## Datos

Los datos viven en `public/data/` y se generan con `scripts/parse_konbriefing.py` a partir de [konbriefing.com](https://konbriefing.com/en-topics/cyber-attacks) y Natural Earth:

- `incidents.json`: `meta`, `clusters`, `arcs`, `incidents`.
- `world-land.json`: `polys` (117 polígonos cerrados) y `dots` (2.517 puntos Fibonacci sobre tierra).

Los tipos estrictos están en `src/types/incidents.ts`.

## Estructura

```
src/
├── types/incidents.ts        tipos del dataset y de los filtros
├── lib/
│   ├── geo.ts                lat/lon → Vector3, slerp, arcos geodésicos, costas, grilla
│   ├── filters.ts            filtrado puro (Tiers, cascadas, CIA, búsqueda, "siguiente crítico")
│   ├── tiers.ts / format.ts  metadatos de Tier, fechas y formato numérico (37,6M · €100M)
│   ├── shaders.ts            GLSL (atmósfera, puntos, anillos pulsantes, viajeros de arcos)
│   └── __tests__/            Vitest: geo, filters, format
├── components/
│   ├── CyberGlobe.tsx        escena Three.js (OrbitControls, InstancedMesh, raycasting, flyTo)
│   ├── IncidentDrawer.tsx    ventana de detalle glassmorphism / bottom-sheet en móvil
│   ├── TopHud.tsx            marca, contadores vivos, buscador, accesos
│   ├── BottomDock.tsx        filtros, cascadas, CIA, vuelos de cámara, pausa del giro
│   ├── SpotlightPanel.tsx    casos insignia
│   └── MethodologyModal.tsx  metodología y sesgo de cobertura
└── App.tsx                   estado, filtros y composición
```

`CyberGlobe` libera geometrías, materiales, texturas, `ResizeObserver`, listeners, `requestAnimationFrame` y el contexto WebGL al desmontarse.

## Deploy

`vite.config.ts` usa `base: './'`, así que `dist/` se sirve desde cualquier ruta sin configuración extra: GitHub Pages, Vercel o Cloudflare Pages (comando `npm run build`, directorio de salida `dist`).
