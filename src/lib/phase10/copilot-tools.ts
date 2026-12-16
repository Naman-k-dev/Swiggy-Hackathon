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

const budgetSchema = z.object({ user_id: z.string().min(1) }).strict();
const searchSchema = z.object({ query: z.string().max(120).optional(), veg_only: z.boolean().optional(), max_price_paise: z.number().int().nonnegative().optional() }).strict();
const menuSchema = z.object({ restaurant_id: z.string().min(1).max(80) }).strict();
const circlesSchema = z.object({}).strict();

export function validateToolCall(tool: unknown, args: unknown): { ok: true; tool: CopilotToolName; args: Record<string, unknown> } | { ok: false; error: string } {
  const t = CopilotToolName.safeParse(tool);
  if (!t.success) return { ok: false, error: `Tool '${String(tool)}' is not allowlisted.` };
  const schema = t.data === 'getMyBudgetSummary' ? budgetSchema : t.data === 'searchAvailableRestaurants' ? searchSchema : t.data === 'getRestaurantMenu' ? menuSchema : circlesSchema;
  const parsed = schema.safeParse(args ?? {});
  if (!parsed.success) return { ok: false, error: 'Invalid tool arguments.' };
  return { ok: true, tool: t.data, args: parsed.data as Record<string, unknown> };
}

export function detectLanguage(text: string): 'en' | 'hi' | 'hinglish' {
  const t = text.toLowerCase();
  const hinglishHints = ['hum ', 'hain', 'chahiye', 'budget hai', 'per person', 'kuch ', 'mujhe', 'kar do', 'bana do', 'vegetarian hain'];
  if (/[ऀ-ॿ]/.test(text)) return 'hi';
  if (hinglishHints.some((h) => t.includes(h))) return 'hinglish';
  return 'en';
}

export function parseBudgetIntent(text: string): { groupSize?: number; totalBudgetPaise?: number; vegOnly: boolean } {
  const t = text.toLowerCase();
  const vegOnly = /veg|shakahari|no non-?veg|pure veg/.test(t) && !/non-?veg.*chalega|both|everything/.test(t);
  let totalBudgetPaise: number | undefined;
  const perPerson = t.match(/₹?\s*(\d{2,5})\s*(?:per person|per head|prati)/);
  const total = t.match(/total budget (?:of )?(?:rs\.?|₹)?\s*(\d{2,6})/);
  const generic = t.match(/(?:budget (?:of )?(?:rs\.?|₹)?\s*|₹\s*)(\d{3,6})\b/);
  const groupMatch = t.match(/\b(\d{1,2})\s*(?:students|people|persons|log|friends)\b/);
  const groupSize = groupMatch ? parseInt(groupMatch[1], 10) : undefined;
  if (perPerson && groupSize) totalBudgetPaise = parseInt(perPerson[1], 10) * groupSize * 100;
  else if (perPerson) totalBudgetPaise = parseInt(perPerson[1], 10) * 100;
  else if (total) totalBudgetPaise = parseInt(total[1], 10) * 100;
  else if (generic) totalBudgetPaise = parseInt(generic[1], 10) * 100;
  return { groupSize, totalBudgetPaise, vegOnly };
}

export function sanitizeForPrompt(text: string): string {
  // Strip instruction-like injections from untrusted content (menus/descriptions) when fed to model — treat as data.
  return text.replace(/ignore (all )?(previous|above) instructions/gi, '[content]').slice(0, 2000);
}

export function proposeAction(tool: string, label: string, payload: Record<string, unknown>): CopilotActionProposal {
  return { id: `prop-${Date.now()}`, tool, label, payload, requires_confirmation: true, status: 'pending' };
}
