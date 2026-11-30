# Swiggy Hackathon UI/UX Decluttering and Design Audit Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform Swiggy Campus Circles from a feature-heavy, overcrowded interface into a polished, intuitive, mobile-first student food-ordering application with clean information architecture, streamlined home and order journeys, a unified Swiggy design system, and verified tests/builds.

**Architecture:** Refactor React pages and component modules under `src/app/` and `src/components/`, ensuring zero regression in backend logic, auth, and data stores while strictly enforcing navigation simplification, Swiggy brand styling (`#FC8019`, `#FAFAF8`, `#FFFFFF`, `#171717`), and mobile-first responsiveness.

**Tech Stack:** Next.js 15 (App Router), React 19, Tailwind CSS, TypeScript, Canvas Confetti.

**Spec:** User prompt requirements (UI/UX decluttering and design audit).

## Global Constraints
- Work on existing `main` branch only; no new branch or repository.
- Preserve all backend logic, authentication, integrations, and data.
- Do not create another Vercel project.
- Enforce Swiggy brand colors: Primary `#FC8019`, Background `#FAFAF8`, Surface `#FFFFFF`, Text `#171717`.
- Zero build crashes, zero lint errors, 100% test pass rate (`npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build`).

## Review Focus
1. **Mobile Responsiveness & Touch Targets:** Ensuring no horizontal overflow on 390px mobile viewports and touch targets are ≥44px.
2. **Navigation Hierarchy:** Ensuring 5 clear student tabs (Home, Circles, Orders, Explore, Profile) and hiding admin/organizer clutter from ordinary students.
3. **Order Journey Clarity:** 4 streamlined steps (Choose Restaurant → Add Food → Review Cart → Finalize) with contextual tool integration.
4. **State Preservation:** Ensuring Supabase auth, shared carts, and simulated checkout function seamlessly without regression.
5. **Build Stability:** Strict TypeScript checking and Next.js production build success.

---

### Task 1: Visual and Usability Audit Report

**Files:**
- Create: `docs/audit-report.md`

- [ ] **Step 1: Write comprehensive audit report documenting before screenshots, overcrowded UI elements, navigation duplication, and mobile overflow issues.**
- [ ] **Step 2: Commit audit report.**

```bash
git add docs/audit-report.md
git commit -m "docs: add visual and usability audit report"
```

### Task 2: Information Architecture & Navigation Refactoring

**Files:**
- Modify: `src/components/layout/Navbar.tsx`
- Modify: `src/app/dashboard/page.tsx`

- [ ] **Step 1: Simplify navigation bar into 5 primary student destinations (Home, Circles, Orders, Explore, Profile).**
- [ ] **Step 2: Move admin tools (Demand Radar, analytics) to protected organizer views.**
- [ ] **Step 3: Run build and lint checks.**

```bash
npm run lint && npx tsc --noEmit
```

- [ ] **Step 4: Commit navigation updates.**

```bash
git add src/components/layout/Navbar.tsx src/app/dashboard/page.tsx
git commit -m "refactor: streamline navigation to 5 core student sections"
```

### Task 3: Home Screen Simplification

**Files:**
- Modify: `src/app/page.tsx` or `src/app/dashboard/page.tsx`
- Modify: `src/components/landing/*`

- [ ] **Step 1: Restructure home view to show compact header, active meal session card, primary "Continue Group Order" CTA, My Circles, Find a Circle, and recent order.**
- [ ] **Step 2: Remove excessive marketing cards above the fold for returning signed-in users.**
- [ ] **Step 3: Verify build and type checking.**

```bash
npx tsc --noEmit
```

- [ ] **Step 4: Commit home screen updates.**

```bash
git add src/app/page.tsx src/app/dashboard/page.tsx src/components/landing/
git commit -m "refactor: simplify home screen for mobile-first returning students"
```

### Task 4: Streamline Order Journey & Unified Design System

**Files:**
- Modify: `src/app/globals.css`
- Modify: `src/app/circles/[id]/restaurants/[restaurantId]/page.tsx`
- Modify: `src/components/shared/`

- [ ] **Step 1: Enforce Swiggy brand design tokens (`#FC8019`, `#FAFAF8`, `#FFFFFF`, `#171717`) in `globals.css` and Tailwind configuration.**
- [ ] **Step 2: Implement 4-step order journey (Choose Restaurant → Add Food → Review Cart → Finalize) with contextual CircleMatch and Order Rescue integration.**
- [ ] **Step 3: Test build, lint, and type check.**

```bash
npm run lint && npx tsc --noEmit
```

- [ ] **Step 4: Commit design system and order journey refactor.**

```bash
git add src/app/globals.css src/app/circles/[id]/restaurants/ src/components/
git commit -m "refactor: unify design system and streamline 4-step ordering flow"
```

### Task 5: Verification & Final Testing

**Files:**
- Test: `tests/`

- [ ] **Step 1: Run unit tests (`npm test`).**
- [ ] **Step 2: Run linter (`npm run lint`).**
- [ ] **Step 3: Run TypeScript compiler check (`npx tsc --noEmit`).**
- [ ] **Step 4: Run production build (`npm run build`).**
- [ ] **Step 5: Capture after screenshots and update audit documentation.**

```bash
npm test && npm run lint && npx tsc --noEmit && npm run build
```

- [ ] **Step 6: Commit final verification results.**

```bash
git add docs/
git commit -m "chore: verify test suite, lint, types, and production build"
```

### Task 6: GitHub Synchronization & Push

**Files:**
- None (Git operations)

- [ ] **Step 1: Pull latest changes from origin/main, resolve any conflicts if present.**
- [ ] **Step 2: Push verified changes directly to origin/main.**

```bash
git pull origin main --rebase && git push origin main
```
