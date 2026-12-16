# 3D Rendering Architecture — Swiggy Campus Circles

## 1. Procedural Food Models (Preserved)
- **Location:** `public/campus3d/food3d.js` and `src/components/campus3d/Campus3DHero.tsx`
- **Mechanism:** Canvas-based software Mesh math. Procedural geometry for pizza, burger, biryani, and kathi rolls with custom shaders, textures (dough pores, sesame seeds, cheese drips), perspective projection, and dynamic lighting.
- **Performance:** Lazy-loaded scripts, pause when tab hidden, software fallback rendering, reduced-motion respect, Campus Lite suitability.

## 2. Interactive 3D Campus Map (Phase 10)
- **Location:** `src/components/phase10/Interactive3DCampusMap.tsx`
- **Route:** `/explore`
- **Mechanism:** Software projected isometric 3D geometry (SVG/canvas). Extruded building meshes for academic blocks, hostels, gates, and courtyards with contact shadow depth. Interactive drag rotate, zoom, building selection, and keyboard arrows.
- **Accessibility:** Hidden `role="application"` keyboard controls, complete accessible list fallback of locations, `prefers-reduced-motion` gating of auto-rotation.
- **Labelling:** Clearly marked **ILLUSTRATIVE MODEL** and *Software 3D Renderer* (hardware WebGL not claimed).
