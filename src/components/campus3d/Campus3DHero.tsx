'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import './campus3d.css';

type SceneOptions = {
  embedded?: boolean;
  assetBase?: string;
  links?: { home: string; dashboard: string; auth: string; create: string; learn: string };
  onNavigate?: (href: string) => void;
};
type SceneController = { destroy: () => void };
type CampusWindow = Window & {
  CampusFoodGL?: unknown;
  Campus3D?: { mount: (root: HTMLElement, options: SceneOptions) => SceneController };
};
let loading: Promise<void> | undefined;
function loadScript(url: string) {
  return new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = url;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => { script.remove(); reject(new Error(`Could not load ${url}`)); };
    document.head.appendChild(script);
  });
}
function loadEngine() {
  const win = window as CampusWindow;
  if (win.CampusFoodGL && win.Campus3D) return Promise.resolve();
  if (!loading) {
    loading = (async () => {
      if (!win.CampusFoodGL) await loadScript('/campus3d/food3d.js');
      if (!win.Campus3D) await loadScript('/campus3d/slider.js');
    })().catch((error: unknown) => { loading = undefined; throw error; });
  }
  return loading;
}

export function Campus3DHero() {
  const root = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const navigateRef = useRef(router);
  useEffect(() => { navigateRef.current = router; }, [router]);
  useEffect(() => {
    let cancelled = false;
    let instance: SceneController | undefined;
    const host = root.current;
    loadEngine().then(() => {
      if (cancelled || !host) return;
      const engine = (window as CampusWindow).Campus3D;
      if (!engine) return;
      instance = engine.mount(host, {
        embedded: true,
        assetBase: '/campus3d/assets/',
        links: { home: '/', dashboard: '/dashboard', auth: '/auth', create: '/circles/create', learn: '#how-it-works' },
        onNavigate: (href) => navigateRef.current.push(href),
      });
    }).catch(() => {
      // SSR fallback below stays visible on load failure; no auth or app state is modified.
      if (!cancelled && host) delete host.dataset.ready;
    });
    return () => { cancelled = true; instance?.destroy(); };
  }, []);
  return (
    <div>
      <div className="cc3d-host" ref={root} />
      <section className="cc3d cc3d-fallback" aria-label="Campus Circles introduction">
        <p>SWIGGY FOOD FOR THOUGHT 2.0 · CAMPUS CIRCLES</p>
        <h1>Better food, together.</h1>
        <p>Plan meals, choose a restaurant and build one shared circle.</p>
        <Link href="/circles/create">Create your circle ↗</Link>
        <p><Link href="/dashboard">Open student dashboard</Link></p>
        <p><a href="#how-it-works">See how it works</a></p>
      </section>
    </div>
  );
}
