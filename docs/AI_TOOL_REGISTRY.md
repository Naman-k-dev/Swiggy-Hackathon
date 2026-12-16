# AI Tool Registry — Campus Copilot & Gemini Services

## 1. Gemini Service Singleton (`src/lib/services/gemini-service.ts`)
Server-side only (`@google/genai` 3.6.1). API key accessed exclusively via `process.env.GEMINI_API_KEY`. All calls wrapped in a 4-second timeout race with deterministic fallbacks in case of `RATE_LIMITED`, `TIMEOUT`, or `AUTH_FAILED`.

## 2. Campus Copilot Allowlist (`src/lib/phase10/copilot-tools.ts`)
All tools are read-only (`READ_ONLY_TOOLS` Set contains no mutating/ordering operations). Input schemas are validated strictly via Zod `.strict()` objects (extra keys rejected).

| Tool Name | Purpose | Read-Only |
|---|---|---|
| `getMyCircles` | Fetch user's circles | Yes |
| `getMyBudgetSummary` | Retrieve remaining budget | Yes |
| `searchAvailableRestaurants` | Search catalog by query, veg, price | Yes |
| `getRestaurantMenu` | Retrieve menu for specific restaurant | Yes |
| `calculateGroupMealMatch` | Compute CircleMatch options | Yes |
| `compareFeasibleBaskets` | Compare Best Basket options across restaurants | Yes |
| `suggestMealWindows` | Suggest common free periods | Yes |
| `generateWeeklyPlan` | Deterministic weekly plan generation | Yes |
| `getActiveOrderingSession` | Retrieve active cart/session | Yes |

## 3. Security Protocols
- Prompt sanitization: Input stripped of injection patterns (`ignore all previous instructions` -> `[content]`) and truncated to 2000 chars.
- Action proposals: Stateful actions returned only as unapplied proposals requiring explicit user confirmation (`requires_confirmation: true`).
- Rate limiting: 20 requests/minute per IP (in-memory; documented cold-start limitation).
