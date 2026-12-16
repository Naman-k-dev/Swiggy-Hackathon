# Security Validation — Swiggy Campus Circles (Phase 10)

## 1. Authentication & Authorization
- Supabase Auth with server-validated sessions. Client user IDs are never trusted.
- All API routes implement Zod input schema validation (`/api/copilot`, `/api/circlematch/explain`, `/api/pilot/*`).

## 2. Copilot Hardening
- **Allowlist:** Only 9 read-only tools permitted. No delete/pay/order/create operations exposed.
- **Prompt Injection:** Input sanitization strips `ignore all previous instructions` patterns and truncates to 2000 characters.
- **Rate Limiting:** 20 requests/minute per IP on `/api/copilot`.
- **State Changes:** Model output never directly mutates the database; returned only as confirmation proposals.

## 3. Secret Management
- `GEMINI_API_KEY` accessed server-side only. Never prefixed with `NEXT_PUBLIC_`.
- No service-role keys exposed to browser JavaScript.
- A previously exposed Google AI Studio credential was **not** reused; deployments must use a rotated credential.

## 4. Privacy-First Design
- **Timetable Sync:** Exposes aggregate counts only (`"3 of 3 members available..."`), never class names, private descriptions, or real-time positions.
- **Nutrition:** Private by default; nutritional values displayed only when catalog reliability is verified (`unknown` otherwise).
- **Wallet:** Personal budgets are never visible to circle admins or peers.

## 5. Tests
- 91 passing automated tests in `tests/*.test.mjs`, including Security Authorization Suite (cross-member cart edits, expired deadlines, guest joins, demo isolation) and Copilot allowlist validation.
