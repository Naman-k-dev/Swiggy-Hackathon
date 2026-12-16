import { z } from 'zod';

/**
 * Campus Copilot — allowlisted tool registry.
 * Gemini never gets DB/shell access. Every tool validates auth + input schema server-side.
 * State-changing actions return a PROPOSAL requiring explicit user confirmation; model text never mutates DB.
 */
export const CopilotToolName = z.enum([
  'getMyCircles',
  'getMyBudgetSummary',
  'searchAvailableRestaurants',
  'getRestaurantMenu',
  'calculateGroupMealMatch',
  'compareFeasibleBaskets',
  'suggestMealWindows',
  'generateWeeklyPlan',
  'getActiveOrderingSession',
]);
export type CopilotToolName = z.infer<typeof CopilotToolName>;

export const READ_ONLY_TOOLS = new Set<CopilotToolName>(['getMyCircles','getMyBudgetSummary','searchAvailableRestaurants','getRestaurantMenu','calculateGroupMealMatch','compareFeasibleBaskets','suggestMealWindows','generateWeeklyPlan','getActiveOrderingSession']);

export interface CopilotActionProposal {
  id: string;
  tool: string;
  label: string;
  payload: Record<string, unknown>;
  requires_confirmation: true;
  status: 'pending' | 'confirmed' | 'dismissed';
}

const budgetSchema = z.object({ user_id: z.string().min(1).max(120) }).strict();
const searchSchema = z.object({ query: z.string().max(120).optional(), veg_only: z.boolean().optional(), max_price_paise: z.number().int().nonnegative().max(10_000_000).optional() }).strict();
const menuSchema = z.object({ restaurant_id: z.string().min(1).max(80) }).strict();
const circlesSchema = z.object({}).strict();
const sessionSchema = z.object({ circle_id: z.string().min(1).max(120).optional() }).strict();
const windowSchema = z.object({
  day: z.enum(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const).optional(),
  members_count: z.number().int().min(1).max(20).optional(),
}).strict();
const plannerSchema = z.object({
  weekly_budget_paise: z.number().int().nonnegative().max(100_000_000).optional(),
  veg_only: z.boolean().optional(),
}).strict();
const groupSchema = z.object({
  members_count: z.number().int().min(1).max(20).optional(),
  total_budget_paise: z.number().int().nonnegative().max(10_000_000).optional(),
  veg_only: z.boolean().optional(),
}).strict();

export function validateToolCall(tool: unknown, args: unknown): { ok: true; tool: CopilotToolName; args: Record<string, unknown> } | { ok: false; error: string } {
  const t = CopilotToolName.safeParse(tool);
  if (!t.success) return { ok: false, error: `Tool '${String(tool)}' is not allowlisted.` };
  const schema =
    t.data === 'getMyBudgetSummary' ? budgetSchema
    : t.data === 'searchAvailableRestaurants' ? searchSchema
    : t.data === 'getRestaurantMenu' ? menuSchema
    : t.data === 'getActiveOrderingSession' ? sessionSchema
    : t.data === 'suggestMealWindows' ? windowSchema
    : t.data === 'generateWeeklyPlan' ? plannerSchema
    : (t.data === 'calculateGroupMealMatch' || t.data === 'compareFeasibleBaskets') ? groupSchema
    : circlesSchema;
  const parsed = schema.safeParse(args ?? {});
  if (!parsed.success) return { ok: false, error: 'Invalid tool arguments.' };
  return { ok: true, tool: t.data, args: parsed.data as Record<string, unknown> };
}

export function detectLanguage(text: string): 'en' | 'hi' | 'hinglish' {
  const safe = String(text || '');
  const t = safe.toLowerCase();
  const hinglishHints = ['hum ', 'hain', 'chahiye', 'budget hai', 'per person', 'kuch ', 'mujhe', 'kar do', 'bana do', 'vegetarian hain', 'hai', 'ho ', 'nahi', 'bhi '];
  // Devanagari block U+0900–U+097F — correct range (previous range started mid-block).
  if (/[ऀ-ॿ]/.test(safe)) return 'hi';
  if (hinglishHints.some((h) => t.includes(h))) return 'hinglish';
  return 'en';
}

export function parseBudgetIntent(text: string): { groupSize?: number; totalBudgetPaise?: number; vegOnly: boolean } {
  const t = String(text || '').toLowerCase();
  const vegOnly = /veg|shakahari|no non-?veg|pure veg/.test(t) && !/non-?veg.*chalega|both|everything/.test(t);
  let totalBudgetPaise: number | undefined;
  const perPerson = t.match(/₹?\s*(\d{2,5})\s*(?:per person|per head|prati)/);
  const total = t.match(/(?:total budget|budget)\s*(?:of\s*)?(?:rs\.?|₹)?\s*(\d{2,6})/);
  const generic = t.match(/(?:budget\s*(?:of\s*)?(?:rs\.?|₹)?\s*|₹\s*)(\d{3,6})\b/);
  const groupMatch = t.match(/\b(\d{1,2})\s*(?:students|people|persons|log|friends)\b/);
  const groupSizeRaw = groupMatch ? parseInt(groupMatch[1], 10) : undefined;
  const groupSize = groupSizeRaw !== undefined && groupSizeRaw >= 1 && groupSizeRaw <= 20 ? groupSizeRaw : undefined;
  const toPaise = (s: string | undefined) => {
    if (!s) return undefined;
    const n = parseInt(s, 10);
    return Number.isFinite(n) && n > 0 ? n * 100 : undefined;
  };
  if (perPerson && groupSize) totalBudgetPaise = (toPaise(perPerson[1]) || 0) * groupSize || undefined;
  else if (perPerson) totalBudgetPaise = toPaise(perPerson[1]);
  else if (total) totalBudgetPaise = toPaise(total[1]);
  else if (generic) totalBudgetPaise = toPaise(generic[1]);
  return { groupSize, totalBudgetPaise, vegOnly };
}

export function sanitizeForPrompt(text: string): string {
  // Strip instruction-like injections from untrusted content (menus/descriptions) when fed to model — treat as data.
  const safe = String(text || '');
  return safe
    .replace(/ignore (all )?(previous|above|prior) instructions/gi, '[content]')
    .replace(/system\s*:/gi, '[content]')
    .replace(/you are now/gi, '[content]')
    .slice(0, 2000);
}

export function proposeAction(tool: string, label: string, payload: Record<string, unknown>): CopilotActionProposal {
  // Payload keys are bounded/truncated so a proposal can never smuggle
  // oversized or secret-bearing blobs to the client.
  const safePayload: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(payload || {})) {
    if (typeof v === 'string') safePayload[k] = v.slice(0, 200);
    else if (typeof v === 'number' || typeof v === 'boolean' || v === null) safePayload[k] = v;
    else safePayload[k] = String(v).slice(0, 200);
  }
  return { id: `prop-${Date.now()}`, tool: String(tool || '').slice(0, 80), label: String(label || '').slice(0, 200), payload: safePayload, requires_confirmation: true, status: 'pending' };
}
