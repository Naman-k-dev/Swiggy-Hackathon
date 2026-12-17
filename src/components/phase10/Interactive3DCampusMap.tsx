'use client';

import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { MapPin, RotateCcw, ZoomIn, ZoomOut, Navigation, List } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { CampusMapLocation } from '@/types/phase10';
import { useApp } from '@/lib/store/demo-context';
import {
  buildCampusGeometry,
  projectPoint,
  renderCampusSoftware3D,
  type CameraState,
} from '@/lib/phase10/campus-map-3d';

const BASE_LOCATIONS: Omit<CampusMapLocation, 'active_orders_count'>[] = [
  { id: 'loc-main-gate', name: 'Main Gate Pickup Hub', category: 'food_pickup', coordinates: { x: 0, y: 44, z: 125 }, pickup_point_description: 'Primary Swiggy delivery gate. Share Pickup Pass QR.', building_code: 'GATE-01' },
  { id: 'loc-hostel-a', name: 'Hostel Block A', category: 'hostel', coordinates: { x: -145, y: 52, z: -60 }, pickup_point_description: 'Hostel A common room collection desk.', building_code: 'HST-A' },
  { id: 'loc-hostel-b', name: 'Hostel Block B', category: 'hostel', coordinates: { x: 145, y: 52, z: -60 }, pickup_point_description: 'Hostel B reception pickup counter.', building_code: 'HST-B' },
  { id: 'loc-academic', name: 'Academic Block Central', category: 'academic', coordinates: { x: 0, y: 84, z: -155 }, pickup_point_description: 'Main academic building. Food collection only during breaks.', building_code: 'ACAD-01' },
  { id: 'loc-central-court', name: 'Central Courtyard', category: 'food_pickup', coordinates: { x: 0, y: 10, z: -40 }, pickup_point_description: 'Open courtyard seating. Event catering pickup zone.', building_code: 'COURT' },
];

interface Interactive3DCampusMapProps {
  locations?: CampusMapLocation[];
  onSelectLocation?: (loc: CampusMapLocation) => void;
}

const DEFAULT_CAMERA: CameraState = { yaw: 0.55, pitch: 0.52, zoom: 0.92, panX: 0, panY: 0 };

export function Interactive3DCampusMap({ locations, onSelectLocation }: Interactive3DCampusMapProps) {
  const { getUserCircles, getSession } = useApp();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [renderMode, setRenderMode] = useState<'3d_canvas' | 'fallback_list'>('3d_canvas');
  const [cam, setCam] = useState<CameraState>(DEFAULT_CAMERA);
  const [selectedId, setSelectedId] = useState<string>('loc-main-gate');
  const [dragMode, setDragMode] = useState<'none' | 'orbit' | 'pan'>('none');
  const [lastPos, setLastPos] = useState({ x: 0, y: 0 });
  const [prefersReducedMotion] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  // Compute real active session counts per pickup location (zero fictional counts)
  const resolvedLocations: CampusMapLocation[] = useMemo(() => {
    if (locations) return locations;
    const activeSessions = getUserCircles()
      .map((c) => getSession(c.id))
      .filter((s): s is NonNullable<typeof s> => Boolean(s && (s.status === 'open' || s.status === 'locked')));
    return BASE_LOCATIONS.map((loc) => {
      const count = activeSessions.filter((s) =>
        (s.delivery_location || '').toLowerCase().includes(loc.name.split(' ')[0].toLowerCase())
      ).length;
      return { ...loc, active_orders_count: count };
    });
  }, [locations, getUserCircles, getSession]);

  const selectedLoc = useMemo(
    () => resolvedLocations.find((l) => l.id === selectedId) || resolvedLocations[0],
    [resolvedLocations, selectedId]
  );

  const geometry = useMemo(() => buildCampusGeometry(), []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || renderMode !== '3d_canvas') return;

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setRenderMode('fallback_list');
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setRenderMode('fallback_list');
      return () => canvas.removeEventListener('webglcontextlost', handleContextLost);
    }

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(320, Math.round(rect.width || 640));
    const height = Math.max(240, Math.round(rect.height || 300));
    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
    }
    ctx.save();
    ctx.scale(dpr, dpr);
    renderCampusSoftware3D(ctx, width, height, geometry, cam, selectedId);
    ctx.restore();

    return () => {
      canvas.removeEventListener('webglcontextlost', handleContextLost);
    };
  }, [geometry, cam, selectedId, renderMode]);

  const handlePointerDown = (e: React.PointerEvent) => {
    setDragMode(e.shiftKey || e.button === 2 ? 'pan' : 'orbit');
    setLastPos({ x: e.clientX, y: e.clientY });
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (dragMode === 'none' || prefersReducedMotion) return;
    const dx = e.clientX - lastPos.x;
    const dy = e.clientY - lastPos.y;
    setLastPos({ x: e.clientX, y: e.clientY });
    if (dragMode === 'pan') {
      setCam((c) => ({
        ...c,
        panX: Math.max(-160, Math.min(160, c.panX + dx)),
        panY: Math.max(-120, Math.min(120, c.panY + dy)),
      }));
    } else {
      setCam((c) => ({
        ...c,
        yaw: c.yaw + dx * 0.008,
        pitch: Math.max(0.18, Math.min(1.25, c.pitch + dy * 0.006)),
      }));
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); setCam((c) => ({ ...c, yaw: c.yaw - 0.12 })); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); setCam((c) => ({ ...c, yaw: c.yaw + 0.12 })); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setCam((c) => ({ ...c, pitch: Math.min(1.25, c.pitch + 0.08) })); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setCam((c) => ({ ...c, pitch: Math.max(0.18, c.pitch - 0.08) })); }
    else if (e.key === '+' || e.key === '=') { e.preventDefault(); setCam((c) => ({ ...c, zoom: Math.min(2, c.zoom + 0.15) })); }
    else if (e.key === '-') { e.preventDefault(); setCam((c) => ({ ...c, zoom: Math.max(0.5, c.zoom - 0.15) })); }
    else if (e.key === '0') { e.preventDefault(); setCam(DEFAULT_CAMERA); }
  };

  const handleSelect = useCallback((loc: CampusMapLocation) => {
    setSelectedId(loc.id);
    onSelectLocation?.(loc);
  }, [onSelectLocation]);

  const resetCamera = () => setCam(DEFAULT_CAMERA);

  const markerPositions = useMemo(() => {
    return resolvedLocations.map((loc) => ({
      loc,
      pt: projectPoint(loc.coordinates, cam, 640, 300),
    }));
  }, [resolvedLocations, cam]);

  return (
    <div className="rounded-2xl glass-card dark:bg-slate-900 dark:border-slate-800 p-4 shadow-sm space-y-3" aria-label="Interactive 3D Campus Map — illustrative model">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-orange-100 dark:bg-orange-950/40 flex items-center justify-center text-swiggy-orange">
            <Navigation className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-bold text-sm text-charcoal-900 dark:text-white">3D Campus Map — Pickup Points</h3>
            <p className="text-[10px] text-amber-600 dark:text-amber-400 font-bold">
              Illustrative campus model — not a surveyed campus map (PW Institute of Innovation Noida).
            </p>
          </div>
        </div>
        <div className="flex gap-1">
          <Button size="sm" variant="outline" onClick={() => setCam((c) => ({ ...c, zoom: Math.min(2, c.zoom + 0.15) }))} className="h-7 w-7 p-0 rounded-lg" aria-label="Zoom in"><ZoomIn className="w-3.5 h-3.5" /></Button>
          <Button size="sm" variant="outline" onClick={() => setCam((c) => ({ ...c, zoom: Math.max(0.5, c.zoom - 0.15) }))} className="h-7 w-7 p-0 rounded-lg" aria-label="Zoom out"><ZoomOut className="w-3.5 h-3.5" /></Button>
          <Button size="sm" variant="outline" onClick={resetCamera} className="h-7 px-2 rounded-lg text-[10px] gap-1"><RotateCcw className="w-3 h-3" /> Reset</Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setRenderMode((m) => (m === '3d_canvas' ? 'fallback_list' : '3d_canvas'))}
            className="h-7 px-2 rounded-lg text-[10px]"
          >
            {renderMode === '3d_canvas' ? 'List view' : '3D view'}
          </Button>
        </div>
      </div>

      {renderMode === '3d_canvas' ? (
        <div
          className="relative w-full h-[300px] rounded-xl overflow-hidden bg-slate-900 border border-slate-200 dark:border-slate-700 touch-none select-none cursor-grab active:cursor-grabbing"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={() => setDragMode('none')}
          onPointerLeave={() => setDragMode('none')}
          onContextMenu={(e) => e.preventDefault()}
          onKeyDown={handleKeyDown}
          role="application"
          aria-label="Interactive 3D campus model. Drag to orbit, Shift+drag to pan, arrow keys to rotate, +/- to zoom, 0 to reset."
          tabIndex={0}
        >
          <canvas ref={canvasRef} className="w-full h-full block" />
          {/* Interactive pickup marker overlays projected from 3D coordinates */}
          {markerPositions.map(({ loc, pt }) => {
            const isSelected = loc.id === selectedId;
            const leftPct = Math.max(6, Math.min(94, (pt.sx / 640) * 100));
            const topPct = Math.max(10, Math.min(90, (pt.sy / 300) * 100));
            return (
              <button
                key={loc.id}
                type="button"
                onClick={(e) => { e.stopPropagation(); handleSelect(loc); }}
                style={{ left: `${leftPct}%`, top: `${topPct}%`, transform: 'translate(-50%, -100%)' }}
                className={`absolute px-2 py-1 rounded-full text-[10px] font-bold shadow-md transition-transform ${
                  isSelected
                    ? 'bg-swiggy-orange text-white scale-110 ring-2 ring-white z-20'
                    : 'bg-slate-900/90 text-slate-100 border border-slate-600 hover:bg-swiggy-orange z-10'
                }`}
              >
                {loc.building_code}
                {loc.active_orders_count > 0 ? ` (${loc.active_orders_count})` : ''}
              </button>
            );
          })}
          <div className="absolute bottom-2 left-2 px-2 py-1 rounded bg-black/50 text-[9px] text-white/80 pointer-events-none">
            3D Extruded Mesh Renderer • Drag orbit • Shift+drag pan • Arrow keys
          </div>
        </div>
      ) : (
        <div className="p-3 bg-charcoal-50 dark:bg-slate-800 rounded-xl text-xs text-charcoal-600 dark:text-slate-300">
          Lightweight accessible list mode active. Select any campus pickup point below.
        </div>
      )}

      {selectedLoc && (
        <div className="bg-orange-50/60 dark:bg-slate-800/80 border border-orange-200/50 dark:border-slate-700 p-3 rounded-xl flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-swiggy-orange" />
              <span className="font-bold text-sm text-charcoal-900 dark:text-white">{selectedLoc.name}</span>
              <Badge variant="outline" size="sm" className="text-[9px]">{selectedLoc.building_code}</Badge>
            </div>
            <p className="text-xs text-charcoal-600 dark:text-slate-300 mt-1">{selectedLoc.pickup_point_description}</p>
          </div>
          {selectedLoc.active_orders_count > 0 ? (
            <Badge variant="success" size="sm" className="text-[10px] whitespace-nowrap">
              {selectedLoc.active_orders_count} active session(s)
            </Badge>
          ) : (
            <Badge variant="outline" size="sm" className="text-[10px] whitespace-nowrap">
              Pickup point
            </Badge>
          )}
        </div>
      )}

      <div className="pt-1">
        <p className="text-[10px] font-bold text-charcoal-500 dark:text-slate-400 uppercase tracking-wide mb-1.5 flex items-center gap-1">
          <List className="w-3 h-3" /> Accessible Campus Locations List
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          {resolvedLocations.map((loc) => (
            <button
              key={loc.id}
              type="button"
              onClick={() => handleSelect(loc)}
              className={`text-left px-2.5 py-2 rounded-lg text-xs transition-colors flex items-center justify-between ${
                selectedId === loc.id
                  ? 'bg-orange-50 dark:bg-orange-950/30 text-swiggy-orange border border-swiggy-orange/40 font-bold'
                  : 'bg-charcoal-50/70 dark:bg-slate-800 text-charcoal-700 dark:text-slate-200 hover:bg-charcoal-100 dark:hover:bg-slate-700'
              }`}
            >
              <span>{loc.name}</span>
              <span className="text-[10px] opacity-70">{loc.building_code}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
