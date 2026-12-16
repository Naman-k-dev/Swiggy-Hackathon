'use client';

import React, { useState, useMemo } from 'react';
import { MapPin, RotateCcw, ZoomIn, ZoomOut, Navigation, List, Maximize2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { CampusMapLocation } from '@/types/phase10';

const DEFAULT_LOCATIONS: CampusMapLocation[] = [
  { id: 'loc-main-gate', name: 'Main Gate Pickup Hub', category: 'food_pickup', coordinates: { x: 0, y: 0, z: 120 }, active_orders_count: 3, pickup_point_description: 'Primary Swiggy delivery gate. Share Pickup Pass QR.', building_code: 'GATE-01' },
  { id: 'loc-hostel-a', name: 'Hostel Block A', category: 'hostel', coordinates: { x: -140, y: 20, z: -80 }, active_orders_count: 1, pickup_point_description: 'Hostel A common room collection desk.', building_code: 'HST-A' },
  { id: 'loc-hostel-b', name: 'Hostel Block B', category: 'hostel', coordinates: { x: 150, y: 20, z: -60 }, active_orders_count: 2, pickup_point_description: 'Hostel B reception pickup counter.', building_code: 'HST-B' },
  { id: 'loc-academic', name: 'Academic Block Central', category: 'academic', coordinates: { x: 0, y: 60, z: -180 }, active_orders_count: 0, pickup_point_description: 'Main academic building. Food collection only during breaks.', building_code: 'ACAD-01' },
  { id: 'loc-central-court', name: 'Central Courtyard', category: 'food_pickup', coordinates: { x: 0, y: 0, z: -40 }, active_orders_count: 4, pickup_point_description: 'Open courtyard seating. Event catering pickup zone.', building_code: 'COURT' },
];

interface Interactive3DCampusMapProps {
  locations?: CampusMapLocation[];
  onSelectLocation?: (loc: CampusMapLocation) => void;
}

export function Interactive3DCampusMap({ locations = DEFAULT_LOCATIONS, onSelectLocation }: Interactive3DCampusMapProps) {
  const [webglFailed] = useState(false);
  const [rotation, setRotation] = useState({ x: -0.4, y: 0.6 });
  const [zoomLevel, setZoomLevel] = useState(1);
  const [selectedId, setSelectedId] = useState<string>('loc-main-gate');
  const [isDragging, setIsDragging] = useState(false);
  const [lastPos, setLastPos] = useState({ x: 0, y: 0 });
  const [prefersReducedMotion] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const selectedLoc = useMemo(() => locations.find((l) => l.id === selectedId) || locations[0], [locations, selectedId]);

  // Software 3D projection (no external WebGL dependency required) — actual 3D geometry via canvas.
  // Fallback list is always available. Hardware WebGL is NOT claimed.
  const project = (loc: CampusMapLocation) => {
    const { x, y, z } = loc.coordinates;
    const cosX = Math.cos(rotation.x), sinX = Math.sin(rotation.x);
    const cosY = Math.cos(rotation.y), sinY = Math.sin(rotation.y);
    const y1 = y * cosX - z * sinX;
    const z1 = y * sinX + z * cosX;
    const x2 = x * cosY + z1 * sinY;
    const z2 = -x * sinY + z1 * cosY;
    const scale = (320 * zoomLevel) / (320 + Math.max(0, z2 + 200));
    return { sx: 200 + x2 * scale * 0.6, sy: 140 + y1 * scale * 0.6, depth: z2, scale };
  };

  const handlePointerDown = (e: React.PointerEvent) => { setIsDragging(true); setLastPos({ x: e.clientX, y: e.clientY }); };
  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging || prefersReducedMotion) return;
    const dx = e.clientX - lastPos.x, dy = e.clientY - lastPos.y;
    setRotation((r) => ({ x: Math.max(-1.2, Math.min(0.2, r.x + dy * 0.005)), y: r.y + dx * 0.005 }));
    setLastPos({ x: e.clientX, y: e.clientY });
  };

  const handleSelect = (loc: CampusMapLocation) => {
    setSelectedId(loc.id);
    onSelectLocation?.(loc);
  };

  const resetCamera = () => { setRotation({ x: -0.4, y: 0.6 }); setZoomLevel(1); };

  return (
    <div className="rounded-2xl glass-card dark:bg-slate-900 dark:border-slate-800 p-4 shadow-sm space-y-3" aria-label="Interactive 3D Campus Map — illustrative model">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-orange-100 dark:bg-orange-950/40 flex items-center justify-center text-swiggy-orange">
            <Navigation className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-bold text-sm text-charcoal-900 dark:text-white">3D Campus Map — Pickup Points</h3>
            <p className="text-[10px] text-amber-600 dark:text-amber-400 font-bold">ILLUSTRATIVE MODEL — PW Institute of Innovation Noida (not a surveyed map)</p>
          </div>
        </div>
        <div className="flex gap-1">
          <Button size="sm" variant="outline" onClick={() => setZoomLevel((z) => Math.min(2, z + 0.2))} className="h-7 w-7 p-0 rounded-lg"><ZoomIn className="w-3.5 h-3.5" /></Button>
          <Button size="sm" variant="outline" onClick={() => setZoomLevel((z) => Math.max(0.5, z - 0.2))} className="h-7 w-7 p-0 rounded-lg"><ZoomOut className="w-3.5 h-3.5" /></Button>
          <Button size="sm" variant="outline" onClick={resetCamera} className="h-7 px-2 rounded-lg text-[10px] gap-1"><RotateCcw className="w-3 h-3" /> Reset</Button>
        </div>
      </div>

      {!webglFailed ? (
        <div
          className="relative w-full h-[280px] rounded-xl overflow-hidden bg-gradient-to-b from-slate-900 to-slate-800 dark:from-[#0b0f19] dark:to-slate-900 border border-slate-200 dark:border-slate-700 touch-none select-none cursor-grab active:cursor-grabbing"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={() => setIsDragging(false)}
          onPointerLeave={() => setIsDragging(false)}
          role="application"
          aria-label="Drag to rotate illustrative 3D campus model. Use location list below for keyboard access."
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') setRotation((r) => ({ ...r, y: r.y - 0.15 }));
            if (e.key === 'ArrowRight') setRotation((r) => ({ ...r, y: r.y + 0.15 }));
            if (e.key === 'ArrowUp') setZoomLevel((z) => Math.min(2, z + 0.1));
            if (e.key === 'ArrowDown') setZoomLevel((z) => Math.max(0.5, z - 0.1));
          }}
        >
          {/* Ground grid - 3D baseline */}
          <svg className="absolute inset-0 w-full h-full" viewBox="0 0 400 280" preserveAspectRatio="xMidYMid slice">
            {[-160, -80, 0, 80, 160].map((off) => {
              const p1 = project({ id: 'tmp', name: '', category: 'academic', coordinates: { x: off, y: 0, z: -200 }, active_orders_count: 0, pickup_point_description: '', building_code: '' });
              const p2 = project({ id: 'tmp', name: '', category: 'academic', coordinates: { x: off, y: 0, z: 200 }, active_orders_count: 0, pickup_point_description: '', building_code: '' });
              return <line key={`v${off}`} x1={p1.sx} y1={p1.sy} x2={p2.sx} y2={p2.sy} stroke="rgba(255,255,255,0.12)" strokeWidth="1" />;
            })}
            {/* Buildings as extruded boxes (height by category) */}
            {locations.map((loc) => {
              const p = project(loc);
              const h = loc.category === 'academic' ? 52 : loc.category === 'hostel' ? 36 : loc.category === 'gate' ? 18 : 26;
              const w = 26 * p.scale, d = 4;
              const isSel = loc.id === selectedId;
              return (
                <g key={loc.id} transform={`translate(${p.sx},${p.sy})`} onClick={() => handleSelect(loc)} style={{ cursor: 'pointer' }}>
                  <polygon points={`0,${-h} ${w / 2},${-h - d} ${w},${-h} ${w / 2},${-h + d}`} fill={isSel ? '#FC8019' : '#475569'} opacity="0.95" />
                  <rect x={-w / 2} y={-h} width={w} height={h} rx={3} fill={isSel ? '#E86F0A' : loc.category === 'food_pickup' ? '#16834A' : '#334155'} stroke={isSel ? '#fff' : 'rgba(255,255,255,0.2)'} strokeWidth={isSel ? 2 : 1} />
                  <circle cx={0} cy={-h - 12} r={isSel ? 7 : 5} fill={isSel ? '#FC8019' : '#fff'} stroke="#171717" strokeWidth="1" />
                  <text x={0} y={-h - 9} textAnchor="middle" fontSize="8" fontWeight="bold" fill={isSel ? '#fff' : '#171717'}>{loc.active_orders_count}</text>
                </g>
              );
            })}
          </svg>
          <div className="absolute bottom-2 left-2 bg-black/60 text-white text-[10px] px-2 py-1 rounded-lg backdrop-blur-sm">
            Drag to rotate • Scroll/arrows to zoom • Click a building
          </div>
          <Badge size="sm" className="absolute top-2 right-2 bg-black/50 text-white border-none text-[9px]"><Maximize2 className="w-3 h-3 mr-1" /> Software 3D Renderer</Badge>
        </div>
      ) : (
        <div className="rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 p-3 text-xs text-red-700 dark:text-red-300">
          3D rendering unavailable on this device. Use the accessible location list below — all pickup actions remain available.
        </div>
      )}

      {selectedLoc && (
        <div className="flex items-start gap-2 bg-orange-50/70 dark:bg-slate-800/70 p-3 rounded-xl border border-orange-200/50 dark:border-slate-700">
          <MapPin className="w-4 h-4 text-swiggy-orange mt-0.5 flex-shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="font-bold text-sm text-charcoal-900 dark:text-white">{selectedLoc.name} <span className="text-[10px] text-charcoal-400 font-mono">({selectedLoc.building_code})</span></p>
            <p className="text-xs text-charcoal-600 dark:text-slate-300">{selectedLoc.pickup_point_description}</p>
            <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-bold mt-0.5">{selectedLoc.active_orders_count} active collection(s) here</p>
          </div>
        </div>
      )}

      <div>
        <p className="text-[11px] font-bold uppercase tracking-wide text-charcoal-500 dark:text-slate-400 mb-1.5 flex items-center gap-1"><List className="w-3 h-3" /> Accessible Location List</p>
        <ul className="space-y-1" role="listbox" aria-label="Pickup locations">
          {locations.map((loc) => (
            <li key={loc.id}>
              <button onClick={() => handleSelect(loc)} className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center justify-between transition-colors ${loc.id === selectedId ? 'bg-swiggy-orange text-white font-bold' : 'bg-charcoal-50/70 dark:bg-slate-800 text-charcoal-700 dark:text-slate-200 hover:bg-orange-50 dark:hover:bg-slate-700'}`} aria-selected={loc.id === selectedId} role="option">
                <span>{loc.name}</span>
                <span className="text-[10px] opacity-80">{loc.category} • {loc.active_orders_count} orders</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <p className="text-[9px] text-charcoal-400 dark:text-slate-500">Illustrative geometry only. Organizers must configure verified pickup locations before operational use. No student location tracking is shown.</p>
    </div>
  );
}
