'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useApp } from '@/lib/store/demo-context';
import {
  Users,
  Plus,
  KeyRound,
  ShoppingBag,
  Clock,
  Sparkles,
  AlertCircle,
  Database,
  CheckCircle2,
  FlaskConical,
  UserPlus,
  History,
  ExternalLink,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { formatPaise } from '@/lib/utils';
import { BuddyMatchModal } from '@/components/buddymatch/BuddyMatchModal';
import { CircleGuardActivityModal } from '@/components/security/CircleGuardActivityModal';
import { PrivacySettingsModal } from '@/components/security/PrivacySettingsModal';
import { PilotLabDashboardModal } from '@/components/pilot/PilotLabDashboardModal';
import { BestBasketDrawer } from '@/components/phase10/BestBasketDrawer';
import { CampusWalletWidget } from '@/components/phase10/CampusWalletWidget';
import { CampusCopilotLauncher } from '@/components/phase10/CampusCopilotLauncher';

export default function DashboardPage() {
  const router = useRouter();
  const {
    currentUser,
    isAuthenticated,
    getUserCircles,
    getCircleMembers,
    getSession,
    getOrdersForUser,
    getCircleByInviteCode,
    resolveInviteCode,
    joinCircle,
    importDemoData,
    hasDemoData,
    supabaseSchemaStatus,
    isDemoMode,
  } = useApp();

  const [demoLoadedMsg, setDemoLoadedMsg] = useState(false);
  const [buddyMatchOpen, setBuddyMatchOpen] = useState(false);
  const [securityOpen, setSecurityOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [pilotLabOpen, setPilotLabOpen] = useState(false);
  const [joinModalOpen, setJoinModalOpen] = useState(false);
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);

  const handleImportDemo = () => {
    importDemoData();
    setDemoLoadedMsg(true);
    setTimeout(() => setDemoLoadedMsg(false), 3500);
  };

  React.useEffect(() => {
    if (!isAuthenticated) {
      router.replace('/auth');
    }

    const handleOpenBuddyMatch = () => setBuddyMatchOpen(true);
    const handleOpenSecurity = () => setSecurityOpen(true);
    const handleOpenPrivacy = () => setPrivacyOpen(true);
    const handleOpenPilotLab = () => setPilotLabOpen(true);

    // Handle hash-based modal triggers on mount/hash change
    const checkHash = () => {
      const hash = window.location.hash;
      if (hash === '#buddymatch') setBuddyMatchOpen(true);
      if (hash === '#security') setSecurityOpen(true);
      if (hash === '#privacy') setPrivacyOpen(true);
      if (hash === '#pilot-lab') setPilotLabOpen(true);
      if (hash === '#circles' || hash === '#orders') {
        const el = document.getElementById(hash.substring(1));
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }
    };

    checkHash();
    window.addEventListener('hashchange', checkHash);

    window.addEventListener('open-buddymatch', handleOpenBuddyMatch);
    window.addEventListener('open-security', handleOpenSecurity);
    window.addEventListener('open-privacy', handleOpenPrivacy);
    window.addEventListener('open-pilot-lab', handleOpenPilotLab);

    return () => {
      window.removeEventListener('open-buddymatch', handleOpenBuddyMatch);
      window.removeEventListener('open-security', handleOpenSecurity);
      window.removeEventListener('open-privacy', handleOpenPrivacy);
      window.removeEventListener('open-pilot-lab', handleOpenPilotLab);
      window.removeEventListener('hashchange', checkHash);
    };
  }, [isAuthenticated, router]);

  const userCircles = getUserCircles();
  const userOrders = getOrdersForUser();
  const recentOrder = userOrders[0] || null;

  // Check if any circle has an active ordering session
  const activeSessionCircle = userCircles.find((c) => {
    const session = getSession(c.id);
    return session && (session.status === 'open' || session.status === 'locked');
  });
  const activeSession = activeSessionCircle ? getSession(activeSessionCircle.id) : null;

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError(null);
    const code = inviteCodeInput.trim().toUpperCase();
    if (!code) return;

    const circle = (await resolveInviteCode(code)) || getCircleByInviteCode(code);
    if (!circle) {
      setJoinError('Invalid invite code. Try "CAMPUS24" or "NIGHT300".');
      return;
    }

    const res = await joinCircle(circle.id, code);
    if (res.success) {
      setJoinModalOpen(false);
      setInviteCodeInput('');
      router.push(`/circles/${circle.id}`);
    } else {
      setJoinError(res.message);
    }
  };

  // Today's formatted date
  const todayFormatted = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 space-y-6 bg-[#FAFAF8] dark:bg-slate-950 min-h-screen transition-colors">
      {/* Compact Header */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-charcoal-200/60 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-swiggy-orange flex items-center justify-center text-white font-black text-lg">
              S
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-charcoal-900 dark:text-white tracking-tight">
              Welcome back, {currentUser.full_name.split(' ')[0]}! 👋
            </h1>
          </div>
          <p className="text-xs text-charcoal-500 dark:text-slate-400 mt-0.5">
            {currentUser.college} • {todayFormatted}
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPilotLabOpen(true)}
            className="glass-pill dark:bg-slate-900 dark:border-orange-500/30 text-swiggy-orange hover:bg-orange-50 dark:hover:bg-orange-500/10 rounded-xl gap-1 text-xs font-bold h-8 px-3"
            title="Campus Pilot Lab — Student Empirical Research & Telemetry"
          >
            <FlaskConical className="w-3.5 h-3.5 text-swiggy-orange" />
            <span>Pilot Lab</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleImportDemo}
            className="glass-pill dark:bg-slate-900 dark:border-orange-500/30 text-swiggy-orange hover:bg-orange-50 dark:hover:bg-orange-500/10 rounded-xl gap-1 text-xs font-bold h-8 px-3"
            title="Pre-populate mock campus squads and active carts for judging"
          >
            {demoLoadedMsg ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                <span className="text-emerald-600 dark:text-emerald-400">Loaded!</span>
              </>
            ) : (
              <>
                <Database className="w-3.5 h-3.5 text-swiggy-orange" />
                <span>{hasDemoData ? 'Reload Demo' : 'Import Demo'}</span>
              </>
            )}
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setJoinModalOpen(true)}
            className="glass-pill dark:bg-slate-900 dark:border-slate-700 dark:text-slate-200 rounded-xl gap-1.5 text-xs font-bold h-8 px-3"
          >
            <KeyRound className="w-3.5 h-3.5 text-charcoal-600 dark:text-slate-400" />
            <span>Join Circle</span>
          </Button>

          <Link href="/circles/create">
            <Button size="sm" className="rounded-xl gap-1.5 text-xs font-bold bg-gradient-to-r from-swiggy-orange to-orange-600 text-white border-none h-8 px-3">
              <Plus className="w-3.5 h-3.5" />
              <span>Create</span>
            </Button>
          </Link>
        </div>
      </header>

      {/* Active Order Session - Primary Card */}
      {activeSessionCircle && activeSession && (
        <section className="space-y-3" aria-labelledby="active-session-heading">
          <div className="rounded-2xl glass-card dark:bg-slate-900 dark:border-slate-800 p-4 shadow-sm border-l-4 border-swiggy-orange">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-orange-100 dark:bg-orange-950/30 flex items-center justify-center text-xl flex-shrink-0">
                {activeSessionCircle.emoji || '🍱'}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap mb-1">
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-swiggy-orange text-white">
                    {activeSession.status === 'open' ? 'Order Open' : 'Cart Locked'}
                  </span>
                  <span className="text-xs text-charcoal-400 dark:text-slate-400">• {activeSessionCircle.name}</span>
                </div>
                <h3 className="font-bold text-base text-charcoal-900 dark:text-white truncate">
                  {activeSession.restaurant_name}
                </h3>
                <p className="text-xs text-charcoal-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                  <Clock className="w-3 h-3 text-swiggy-orange" />
                  <span>{activeSession.delivery_location}</span>
                </p>
              </div>
              <Link href={`/circles/${activeSessionCircle.id}`}>
                <Button size="sm" className="bg-swiggy-orange text-white font-bold gap-1.5 hover:bg-swiggy-hover whitespace-nowrap">
                  <ShoppingBag className="w-4 h-4" />
                  <span>Continue Group Order</span>
                </Button>
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* Primary Actions Row - only show for users with circles */}
      {userCircles.length > 0 && (
        <section className="grid grid-cols-2 gap-3" aria-labelledby="quick-actions-heading">
          <Link
            href={`/circles/${userCircles[0].id}`}
            className="rounded-xl glass-card dark:bg-slate-900 dark:border-slate-800 p-4 shadow-sm flex items-center gap-3 hover:border-swiggy-orange transition-colors group"
          >
            <div className="w-10 h-10 rounded-xl bg-swiggy-orange/10 dark:bg-swiggy-orange/20 flex items-center justify-center group-hover:scale-105 transition-transform">
              <Sparkles className="w-5 h-5 text-swiggy-orange" />
            </div>
            <div>
              <p className="font-bold text-sm text-charcoal-900 dark:text-white">CircleMatch AI</p>
              <p className="text-xs text-charcoal-500 dark:text-slate-400">Balance diets & budgets</p>
            </div>
          </Link>
          <Link
            href="/circles/create"
            className="rounded-xl glass-card dark:bg-slate-900 dark:border-slate-800 p-4 shadow-sm flex items-center gap-3 hover:border-emerald-500 transition-colors group"
          >
            <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950/30 flex items-center justify-center group-hover:scale-105 transition-transform">
              <Plus className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div>
              <p className="font-bold text-sm text-charcoal-900 dark:text-white">Create Circle</p>
              <p className="text-xs text-charcoal-500 dark:text-slate-400">New group for meals</p>
            </div>
          </Link>
        </section>
      )}

      {/* My Circles Section — id="circles" is the Navbar HOME→CIRCLES scroll target */}
      <section id="circles" className="space-y-3 scroll-mt-20" aria-labelledby="my-circles-heading">
        <div className="flex items-center justify-between">
          <h2 id="my-circles-heading" className="text-lg font-black text-charcoal-900 dark:text-white tracking-tight">
            My Circles
          </h2>
          <Link
            href="/circles/create"
            className="text-xs font-bold text-swiggy-orange hover:underline flex items-center gap-1"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>New Circle</span>
          </Link>
        </div>

        {userCircles.length === 0 ? (
          <div className="rounded-2xl glass-card dark:bg-slate-900 dark:border-slate-800 p-6 text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl glass-pill dark:bg-slate-800 text-swiggy-orange flex items-center justify-center mx-auto text-2xl">
              🍕
            </div>
            <div>
              <h3 className="font-bold text-base text-charcoal-900 dark:text-white">
                No Circles Yet
              </h3>
              <p className="text-xs text-charcoal-500 dark:text-slate-400 max-w-sm mx-auto mt-1">
                Create a circle for your hostel roommates or join an existing one with an invite code.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row justify-center gap-2">
              <Button
                size="sm"
                onClick={handleImportDemo}
                className="rounded-xl font-bold bg-swiggy-orange text-white shadow-sm flex items-center justify-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Import Demo Squads</span>
              </Button>
              <Button size="sm" onClick={() => setJoinModalOpen(true)} variant="outline" className="glass-pill dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5" />
                <span>Join with Code</span>
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {userCircles.slice(0, 3).map((circle) => {
              const session = getSession(circle.id);
              const members = getCircleMembers(circle.id);
              const isUserAdmin = circle.admin_id === currentUser.id;

              return (
                <Link
                  key={circle.id}
                  href={`/circles/${circle.id}`}
                  className="rounded-xl glass-card dark:bg-slate-900 dark:border-slate-800 p-4 shadow-sm flex items-center gap-3 hover:border-slate-200 dark:hover:border-slate-700 transition-colors group"
                >
                  <div className="w-11 h-11 rounded-xl glass-pill dark:bg-slate-800 dark:border-slate-700 flex items-center justify-center text-xl group-hover:scale-105 transition-transform">
                    {circle.emoji || '🍱'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <h3 className="font-bold text-sm text-charcoal-900 dark:text-white truncate group-hover:text-swiggy-orange transition-colors">
                        {circle.name}
                      </h3>
                      {session?.status === 'open' && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400">
                          Order Open
                        </span>
                      )}
                      {session?.status === 'locked' && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/30 text-amber-600 dark:text-amber-400">
                          Cart Locked
                        </span>
                      )}
                      {isUserAdmin && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-950/30 text-blue-600 dark:text-blue-400">
                          Admin
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-charcoal-500 dark:text-slate-400 flex items-center gap-1 truncate">
                      <Users className="w-3 h-3" />
                      <span>{members.length} members • ₹{circle.preferred_budget}/meal</span>
                    </p>
                  </div>
                  <ExternalLink className="w-4 h-4 text-charcoal-400 dark:text-slate-500 group-hover:text-swiggy-orange transition-colors" />
                </Link>
              );
            })}
            {userCircles.length > 3 && (
              <Link
                href="/circles"
                className="rounded-xl glass-pill dark:bg-slate-900 dark:border-slate-800 p-3 text-center text-sm font-medium text-charcoal-600 dark:text-slate-300 hover:text-swiggy-orange hover:bg-charcoal-50 dark:hover:bg-slate-800 transition-colors"
              >
                View all {userCircles.length} circles
              </Link>
            )}
          </div>
        )}
      </section>

      {/* Recent Order — id="orders" is the Navbar ORDERS scroll target */}
      {recentOrder && (
        <section id="orders" className="space-y-3 scroll-mt-20" aria-labelledby="recent-order-heading">
          <h2 id="recent-order-heading" className="text-lg font-black text-charcoal-900 dark:text-white tracking-tight">
            Recent Order
          </h2>
          <Link
            href={`/circles/${recentOrder.circle_id}/orders/${recentOrder.id}`}
            className="rounded-xl glass-card dark:bg-slate-900 dark:border-slate-800 p-4 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:border-slate-200 dark:hover:border-slate-700 transition-colors"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-xs font-bold text-swiggy-orange">
                  {recentOrder.order_code}
                </span>
                <Badge variant="success" size="sm" className="text-[10px] uppercase font-bold">
                  {recentOrder.status}
                </Badge>
                <span className="text-xs text-charcoal-400 dark:text-slate-500">•</span>
                <span className="text-xs text-charcoal-600 dark:text-slate-300 font-semibold">{recentOrder.circle_name}</span>
              </div>
              <h4 className="font-bold text-sm text-charcoal-900 dark:text-white truncate">
                {recentOrder.restaurant_name}
              </h4>
              <p className="text-xs text-charcoal-500 dark:text-slate-400 truncate">
                {recentOrder.total_items_count} dishes • {recentOrder.delivery_location}
              </p>
            </div>
            <div className="flex items-center gap-3 sm:justify-end border-t sm:border-t-0 pt-3 sm:pt-0 border-charcoal-100 dark:border-slate-800">
              <div className="text-right">
                <p className="text-xs text-charcoal-500 dark:text-slate-400">Your Share</p>
                <p className="text-base font-black text-charcoal-900 dark:text-white">
                  {formatPaise(recentOrder.total_paise)}
                </p>
              </div>
              <History className="w-5 h-5 text-charcoal-400 dark:text-slate-500" />
            </div>
          </Link>
        </section>
      )}

      {/* Cloud Migration Notice */}
      {supabaseSchemaStatus === 'migrations_missing' && !isDemoMode && (
        <section className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 p-4" role="alert">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
            <div className="text-xs">
              <p className="font-bold text-amber-900 dark:text-amber-200">
                Supabase Auth Live • Database Schema Migrations Pending
              </p>
              <p className="text-amber-800/90 dark:text-amber-300/90 mt-0.5">
                Signed-in authentication works via Supabase. Shared circles and carts persist locally until SQL migrations in <code className="font-mono">supabase/migrations/</code> are applied.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Join Circle Modal */}
      <Modal
        isOpen={joinModalOpen}
        onClose={() => {
          setJoinModalOpen(false);
          setJoinError(null);
        }}
        title="Join a Campus Circle"
        description="Enter the 6-letter invite code provided by your circle admin (e.g. CAMPUS24 or NIGHT300)."
      >
        <form onSubmit={handleJoinByCode} className="space-y-4 mt-2">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-charcoal-700 dark:text-slate-300 mb-1.5">
              Invite Code
            </label>
            <input
              type="text"
              value={inviteCodeInput}
              onChange={(e) => setInviteCodeInput(e.target.value.toUpperCase())}
              placeholder="CAMPUS24"
              maxLength={8}
              className="w-full px-4 py-3 text-center font-mono text-lg font-bold tracking-widest rounded-2xl border border-charcoal-200 dark:border-slate-700 bg-charcoal-50/50 dark:bg-slate-800 text-charcoal-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-swiggy-orange uppercase"
              autoFocus
              required
            />
          </div>

          {joinError && (
            <div className="flex items-center gap-1.5 text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 p-2.5 rounded-xl border border-red-200 dark:border-red-900">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{joinError}</span>
            </div>
          )}

          <div className="pt-2 flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="md"
              className="flex-1 rounded-xl dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              onClick={() => setJoinModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" size="md" className="flex-1 rounded-xl font-bold bg-swiggy-orange text-white">
              Join Circle
            </Button>
          </div>
        </form>
      </Modal>

      {/* BuddyMatch Modal */}
      <BuddyMatchModal isOpen={buddyMatchOpen} onClose={() => setBuddyMatchOpen(false)} userProfile={currentUser} />

      {/* CircleGuard Security Modal */}
      <CircleGuardActivityModal isOpen={securityOpen} onClose={() => setSecurityOpen(false)} userId={currentUser?.id || ''} />

      {/* Privacy Settings Modal */}
      <PrivacySettingsModal isOpen={privacyOpen} onClose={() => setPrivacyOpen(false)} userProfile={currentUser} />

      {/* Campus Pilot Lab Modal */}
      <PilotLabDashboardModal isOpen={pilotLabOpen} onClose={() => setPilotLabOpen(false)} currentUser={currentUser} />

      {/* Phase 10 — progressive-disclosure contextual surfaces (Home stays light) */}
      <section aria-label="Phase 10 campus tools" className="space-y-4 mt-6">
        <BestBasketDrawer />
        {currentUser && <CampusWalletWidget userId={currentUser.id} />}
      </section>
      <CampusCopilotLauncher />
    </div>
  );
}
