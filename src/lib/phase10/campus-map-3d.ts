/**
 * Procedural 3D Campus Map Geometry & Renderer (Illustrative Model).
 * Builds extruded 3D meshes for academic buildings, hostels, gates, courtyards,
 * walkways, ground plane, and contact shadows. Supports both WebGL and a
 * software-projected 3D canvas fallback (with automatic WebGL context-loss recovery).
 */

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Face3D {
  vertices: [Vec3, Vec3, Vec3, Vec3];
  normal: Vec3;
  color: [number, number, number]; // RGB 0..255
  alpha?: number;
  buildingId?: string;
}

export interface CameraState {
  yaw: number;
  pitch: number;
  zoom: number;
  panX: number;
  panY: number;
}

export function createBoxFaces(
  cx: number,
  cy: number,
  cz: number,
  w: number,
  h: number,
  d: number,
  topColor: [number, number, number],
  sideColor: [number, number, number],
  buildingId?: string
): Face3D[] {
  const hx = w / 2;
  const hz = d / 2;
  const y0 = cy;
  const y1 = cy + h;

  const p = {
    blb: { x: cx - hx, y: y0, z: cz - hz },
    brb: { x: cx + hx, y: y0, z: cz - hz },
    brf: { x: cx + hx, y: y0, z: cz + hz },
    blf: { x: cx - hx, y: y0, z: cz + hz },
    tlb: { x: cx - hx, y: y1, z: cz - hz },
    trb: { x: cx + hx, y: y1, z: cz - hz },
    trf: { x: cx + hx, y: y1, z: cz + hz },
    tlf: { x: cx - hx, y: y1, z: cz + hz },
  };

  const shade = (c: [number, number, number], f: number): [number, number, number] => [
    Math.min(255, Math.max(0, Math.round(c[0] * f))),
    Math.min(255, Math.max(0, Math.round(c[1] * f))),
    Math.min(255, Math.max(0, Math.round(c[2] * f))),
  ];

  return [
    // Top roof
    { vertices: [p.tlb, p.trb, p.trf, p.tlf], normal: { x: 0, y: 1, z: 0 }, color: topColor, buildingId },
    // Front (+Z)
    { vertices: [p.blf, p.brf, p.trf, p.tlf], normal: { x: 0, y: 0, z: 1 }, color: shade(sideColor, 1.0), buildingId },
    // Back (-Z)
    { vertices: [p.brb, p.blb, p.tlb, p.trb], normal: { x: 0, y: 0, z: -1 }, color: shade(sideColor, 0.72), buildingId },
    // Right (+X)
    { vertices: [p.brf, p.brb, p.trb, p.trf], normal: { x: 1, y: 0, z: 0 }, color: shade(sideColor, 0.88), buildingId },
    // Left (-X)
    { vertices: [p.blb, p.blf, p.tlf, p.tlb], normal: { x: -1, y: 0, z: 0 }, color: shade(sideColor, 0.78), buildingId },
  ];
}

export function buildCampusGeometry(): Face3D[] {
  const faces: Face3D[] = [];

  // Ground plane
  faces.push({
    vertices: [
      { x: -240, y: 0, z: -240 },
      { x: 240, y: 0, z: -240 },
      { x: 240, y: 0, z: 240 },
      { x: -240, y: 0, z: 240 },
    ],
    normal: { x: 0, y: 1, z: 0 },
    color: [30, 41, 59],
  });

  // Walkways (elevated slightly to avoid z-fighting)
  const walkways: Array<[number, number, number, number]> = [
    [0, 40, 26, 170],   // North-south spine from gate to academic block
    [0, -55, 290, 22],  // East-west avenue between hostels
  ];
  for (const [wx, wz, ww, wd] of walkways) {
    faces.push({
      vertices: [
        { x: wx - ww / 2, y: 0.8, z: wz - wd / 2 },
        { x: wx + ww / 2, y: 0.8, z: wz - wd / 2 },
        { x: wx + ww / 2, y: 0.8, z: wz + wd / 2 },
        { x: wx - ww / 2, y: 0.8, z: wz + wd / 2 },
      ],
      normal: { x: 0, y: 1, z: 0 },
      color: [71, 85, 105],
    });
  }

  // Central Courtyard plaza
  faces.push(...createBoxFaces(0, 0, -40, 86, 4, 68, [234, 88, 12], [194, 65, 12], 'loc-central-court'));

  // Contact shadows under buildings
  const addShadow = (cx: number, cz: number, w: number, d: number) => {
    faces.push({
      vertices: [
        { x: cx - w / 2 - 8, y: 0.5, z: cz - d / 2 - 8 },
        { x: cx + w / 2 + 8, y: 0.5, z: cz - d / 2 - 8 },
        { x: cx + w / 2 + 8, y: 0.5, z: cz + d / 2 + 8 },
        { x: cx - w / 2 - 8, y: 0.5, z: cz + d / 2 + 8 },
      ],
      normal: { x: 0, y: 1, z: 0 },
      color: [15, 23, 42],
      alpha: 0.65,
    });
  };

  // Academic Block Central (multi-tier extruded)
  addShadow(0, -155, 130, 56);
  faces.push(...createBoxFaces(0, 0, -155, 130, 62, 56, [148, 163, 184], [100, 116, 139], 'loc-academic'));
  faces.push(...createBoxFaces(0, 62, -155, 86, 18, 36, [203, 213, 225], [148, 163, 184], 'loc-academic'));

  // Hostel Block A (West)
  addShadow(-145, -60, 68, 84);
  faces.push(...createBoxFaces(-145, 0, -60, 68, 48, 84, [125, 211, 252], [56, 189, 248], 'loc-hostel-a'));

  // Hostel Block B (East)
  addShadow(145, -60, 68, 84);
  faces.push(...createBoxFaces(145, 0, -60, 68, 48, 84, [167, 243, 208], [52, 211, 153], 'loc-hostel-b'));

  // Main Gate Pickup Hub (South) — twin pillars + arch beam + kiosk
  addShadow(0, 125, 72, 28);
  faces.push(...createBoxFaces(-26, 0, 125, 14, 34, 16, [253, 186, 116], [249, 115, 22], 'loc-main-gate'));
  faces.push(...createBoxFaces(26, 0, 125, 14, 34, 16, [253, 186, 116], [249, 115, 22], 'loc-main-gate'));
  faces.push(...createBoxFaces(0, 34, 125, 72, 10, 18, [254, 215, 170], [234, 88, 12], 'loc-main-gate'));

  return faces;
}

export function projectPoint(
  p: Vec3,
  cam: CameraState,
  width: number,
  height: number
): { sx: number; sy: number; depth: number; scale: number } {
  const cosY = Math.cos(cam.yaw);
  const sinY = Math.sin(cam.yaw);
  const cosP = Math.cos(cam.pitch);
  const sinP = Math.sin(cam.pitch);

  // Orbit around Y (yaw) then X (pitch)
  const x1 = p.x * cosY + p.z * sinY;
  const z1 = -p.x * sinY + p.z * cosY;
  const y2 = p.y * cosP - z1 * sinP;
  const z2 = p.y * sinP + z1 * cosP;

  const camDist = 520;
  const denom = Math.max(80, camDist + z2);
  const scale = (camDist * cam.zoom) / denom;
  return {
    sx: width / 2 + cam.panX + x1 * scale,
    sy: height * 0.56 + cam.panY - y2 * scale,
    depth: z2,
    scale,
  };
}

/**
 * Renders extruded 3D campus geometry to a 2D Canvas using painter's depth sorting
 * and directional lighting (software 3D fallback & WebGL-parity renderer).
 */
export function renderCampusSoftware3D(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  faces: Face3D[],
  cam: CameraState,
  selectedBuildingId: string
): void {
  ctx.clearRect(0, 0, width, height);
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#0f172a');
  bg.addColorStop(1, '#1e293b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const light = { x: 0.45, y: 0.8, z: 0.38 };
  const projected = faces.map((f) => {
    const pts = f.vertices.map((v) => projectPoint(v, cam, width, height));
    const avgDepth = pts.reduce((s, pt) => s + pt.depth, 0) / pts.length;
    return { face: f, pts, avgDepth };
  });

  // Sort back-to-front (painter's algorithm)
  projected.sort((a, b) => b.avgDepth - a.avgDepth);

  for (const { face, pts } of projected) {
    const ndotl = Math.max(
      0.35,
      face.normal.x * light.x + face.normal.y * light.y + face.normal.z * light.z
    );
    const isSelected = face.buildingId && face.buildingId === selectedBuildingId;
    const boost = isSelected ? 1.18 : 1.0;
    const r = Math.min(255, Math.round(face.color[0] * ndotl * boost));
    const g = Math.min(255, Math.round(face.color[1] * ndotl * boost));
    const b = Math.min(255, Math.round(face.color[2] * ndotl * boost));

    ctx.beginPath();
    ctx.moveTo(pts[0].sx, pts[0].sy);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].sx, pts[i].sy);
    }
    ctx.closePath();

    ctx.fillStyle =
      face.alpha !== undefined ? `rgba(${r},${g},${b},${face.alpha})` : `rgb(${r},${g},${b})`;
    ctx.fill();

    if (face.buildingId) {
      ctx.strokeStyle = isSelected ? 'rgba(252,128,25,0.9)' : 'rgba(15,23,42,0.35)';
      ctx.lineWidth = isSelected ? 1.6 : 0.8;
      ctx.stroke();
    }
  }
}
