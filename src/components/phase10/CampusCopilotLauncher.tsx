'use client';

import React, { useState, useRef, useEffect } from 'react';
import { MessageCircle, X, Send, Sparkles, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useApp } from '@/lib/store/demo-context';
import { authHeaders } from '@/lib/security/api-client';

interface CopilotProposalUI {
  id: string;
  tool: string;
  label: string;
  payload: Record<string, unknown>;
  status: 'pending' | 'confirmed' | 'dismissed';
}

interface CopilotMessageUI {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  provider?: string;
  proposal?: CopilotProposalUI;
}

const STARTERS = [
  'We are 4 students with a total budget of ₹600',
  'Hum vegetarian hain aur ₹150 per person ka budget hai',
  'Find something spicy for hostel dinner',
  'How much of my monthly food budget is left?',
  'Plan lunch around our free period tomorrow',
];

export function CampusCopilotLauncher({ onOpenChange }: { onOpenChange?: (open: boolean) => void }) {
  const { currentUser } = useApp();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<CopilotMessageUI[]>([
    { id: 'welcome', role: 'assistant', content: 'Hi! I\'m Campus Copilot. Tell me your group size, budget and cravings — in English, Hindi or Hinglish — and I\'ll find feasible options using CircleMatch. I never place real orders.', provider: 'deterministic' },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => { scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' }); }, [messages]);

  const toggle = (open: boolean) => { setIsOpen(open); onOpenChange?.(open); };

  const sendMessage = async (text?: string) => {
    const content = (text || input).trim();
    if (!content || loading) return;
    setInput('');
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', content }]);
    setLoading(true);
    try {
      const headers = await authHeaders(currentUser.id);
      const res = await fetch('/api/copilot', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: content, history: messages.slice(-6) }),
      });
      const data = await res.json().catch(() => ({}));
      const reply = data.reply || data.explanation || 'I couldn\'t process that right now. Try asking for restaurants within a budget.';
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: reply,
          provider: data.provider || 'deterministic',
          ...(data.proposal ? { proposal: data.proposal } : {}),
        },
      ]);
    } catch {
      setMessages((prev) => [...prev, { id: `a-${Date.now()}`, role: 'assistant', content: 'Network issue reaching Copilot. CircleMatch still works directly from your Circle page.', provider: 'deterministic' }]);
    } finally { setLoading(false); }
  };

  const handleProposalDecision = async (msgId: string, proposal: CopilotProposalUI, decision: 'confirmed' | 'dismissed') => {
    try {
      const headers = await authHeaders(currentUser.id);
      await fetch('/api/copilot', {
        method: 'PATCH',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          proposal_id: proposal.id,
          decision,
          tool: proposal.tool,
          payload: proposal.payload,
        }),
      });
    } catch {
      // non-fatal
    }
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId && m.proposal ? { ...m, proposal: { ...m.proposal, status: decision } } : m
      )
    );
  };

  return (
    <>
      {!isOpen && (
        <button onClick={() => toggle(true)} className="fixed bottom-20 right-4 z-50 flex items-center gap-2 bg-swiggy-orange text-white pl-3 pr-4 py-2.5 rounded-full shadow-lg shadow-orange-500/30 font-bold text-xs hover:bg-swiggy-hover transition-all hover:scale-[1.03]" aria-label="Open Campus Copilot assistant">
          <MessageCircle className="w-4 h-4" />
          <span>Campus Copilot</span>
          <span className="flex h-2 w-2 relative"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-60" /><span className="relative inline-flex rounded-full h-2 w-2 bg-white" /></span>
        </button>
      )}

      {isOpen && (
        <div className="fixed inset-0 sm:inset-auto sm:bottom-4 sm:right-4 sm:w-[380px] sm:h-[560px] z-50 flex flex-col bg-white dark:bg-slate-900 sm:rounded-2xl shadow-2xl border border-charcoal-200 dark:border-slate-700 overflow-hidden" role="dialog" aria-label="Campus Copilot assistant" aria-modal="true">
          <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-swiggy-orange to-orange-600 text-white flex-shrink-0">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4" />
              <div>
                <p className="font-bold text-sm leading-tight">Campus Copilot</p>
                <p className="text-[10px] opacity-80">Multilingual • CircleMatch-powered • No auto-orders</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button onClick={() => setMessages(messages.slice(0, 1))} className="text-[10px] font-bold bg-white/20 hover:bg-white/30 px-2 py-1 rounded-lg">Clear</button>
              <button onClick={() => toggle(false)} className="p-1.5 hover:bg-white/20 rounded-lg" aria-label="Close Copilot"><X className="w-4 h-4" /></button>
            </div>
          </div>

          <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 space-y-2.5 bg-[#FAFAF8] dark:bg-slate-950">
            {messages.map((m) => (
              <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[85%] px-3 py-2 rounded-2xl text-xs leading-relaxed ${m.role === 'user' ? 'bg-swiggy-orange text-white rounded-br-md' : 'bg-white dark:bg-slate-800 text-charcoal-800 dark:text-slate-200 border border-charcoal-100 dark:border-slate-700 rounded-bl-md shadow-sm'}`}>
                  <p className="whitespace-pre-wrap">{m.content}</p>
                  {m.proposal && (
                    <div className="mt-2 p-2 rounded-xl bg-orange-50/80 dark:bg-slate-900 border border-orange-200/70 dark:border-slate-700 space-y-1.5">
                      <p className="text-[11px] font-bold text-charcoal-900 dark:text-white">{m.proposal.label}</p>
                      {m.proposal.status === 'pending' ? (
                        <div className="flex gap-1.5">
                          <button type="button" onClick={() => handleProposalDecision(m.id, m.proposal!, 'confirmed')} className="px-2 py-1 rounded-lg bg-swiggy-orange text-white text-[10px] font-bold">Confirm review</button>
                          <button type="button" onClick={() => handleProposalDecision(m.id, m.proposal!, 'dismissed')} className="px-2 py-1 rounded-lg bg-charcoal-100 dark:bg-slate-700 text-charcoal-600 dark:text-slate-300 text-[10px] font-bold">Dismiss</button>
                        </div>
                      ) : (
                        <p className="text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-400">
                          {m.proposal.status === 'confirmed' ? 'Confirmed for Circle review (no order placed)' : 'Dismissed'}
                        </p>
                      )}
                    </div>
                  )}
                  {m.provider && <p className="text-[9px] mt-1 opacity-60 font-bold uppercase tracking-wide">{m.provider === 'gemini' ? 'Gemini • grounded' : 'Deterministic fallback'}</p>}
                </div>
              </div>
            ))}
            {loading && <div className="flex justify-start"><div className="bg-white dark:bg-slate-800 border border-charcoal-100 dark:border-slate-700 px-3 py-2 rounded-2xl rounded-bl-md text-xs text-charcoal-500 dark:text-slate-400 flex items-center gap-1.5"><span className="w-2 h-2 bg-swiggy-orange rounded-full animate-bounce" /> Thinking with CircleMatch…</div></div>}
          </div>

          <div className="px-3 py-2 border-t border-charcoal-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex-shrink-0">
            <div className="flex flex-wrap gap-1.5 mb-2">
              {STARTERS.slice(0, 3).map((s) => (
                <button key={s} onClick={() => sendMessage(s)} className="text-[10px] font-bold px-2 py-1 rounded-full bg-orange-50 dark:bg-slate-800 text-charcoal-600 dark:text-slate-300 border border-orange-200/60 dark:border-slate-700 hover:bg-orange-100 dark:hover:bg-slate-700">{s}</button>
              ))}
            </div>
            <form onSubmit={(e) => { e.preventDefault(); sendMessage(); }} className="flex gap-2">
              <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask in English, Hindi or Hinglish…" className="flex-1 px-3 py-2.5 text-xs rounded-xl border border-charcoal-200 dark:border-slate-700 bg-charcoal-50/50 dark:bg-slate-800 text-charcoal-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-swiggy-orange" aria-label="Message Campus Copilot" />
              <Button type="submit" disabled={loading || !input.trim()} size="sm" className="rounded-xl bg-swiggy-orange text-white px-3"><Send className="w-3.5 h-3.5" /></Button>
            </form>
            <p className="text-[9px] text-charcoal-400 dark:text-slate-500 mt-1.5 flex items-center gap-1"><ShieldCheck className="w-3 h-3 text-emerald-500" /> Actions that change your cart/budget always ask for confirmation first.</p>
          </div>
        </div>
      )}
    </>
  );
}
