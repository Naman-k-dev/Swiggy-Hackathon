'use client';

import React, { use, useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useApp } from '@/lib/store/demo-context';
import {
  Users,
  Plus,
  Minus,
  Sparkles,
  Share2,
  Check,
  Copy,
  ShieldAlert,
  TrendingDown,
  ShoppingBag,
  Utensils,
  RotateCcw,
  Calendar,
  Vote,
  LifeBuoy,
  Lock,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { CircleMatchModal } from '@/components/circlematch/CircleMatchModal';
import { OrderReadinessDashboard } from '@/components/circles/OrderReadinessDashboard';
import { ReorderModal } from '@/components/circles/ReorderModal';
import { SwiggyCartSyncModal } from '@/components/circles/SwiggyCartSyncModal';
import { MealWindowSchedulerModal } from '@/components/circles/MealWindowSchedulerModal';
import { CircleVoteModal } from '@/components/circlevote/CircleVoteModal';
import { OrderRescueModal } from '@/components/rescue/OrderRescueModal';
import { CampusPoolWidget } from '@/components/phase10/CampusPoolWidget';
import { TimetableSyncWidget } from '@/components/phase10/TimetableSyncWidget';
import { formatPaise, formatRupees, calculateMemberSplit } from '@/lib/utils';
import { DemoOrder } from '@/types';
import confetti from 'canvas-confetti';

interface CirclePageProps {
  params: Promise<{
    id: string;
  }>;
}

export default function CircleDetailPage({ params }: CirclePageProps) {
  const resolvedParams = use(params);
  const circleId = resolvedParams.id;

  const router = useRouter();
  const {
    getCircle,
    getCircleMembers,
    isCircleAdmin,
    currentUser,
    isAuthenticated,
    getSession,
    finalizeSession,
    getSessionCartItems,
    updateCartQuantity,
    demoOrders,
    restaurants,
    getMealWindows,
    voteSessions,
    getActiveVoteSession,
    startCircleVote,
    castCircleVote,
    finalizeCircleVote,
    applyVoteWinnerToSession,
    activeRescueIssue,
    triggerOrderRescue,
    acceptRescueReplacement,
    dismissRescueIssue,
    getJudgeDemoScenarios,
    joinCircle,
  } = useApp();

  useEffect(() => {
    if (!isAuthenticated) {
      router.replace('/auth');
    }
  }, [isAuthenticated, router]);

  const circle = getCircle(circleId);
  const members = getCircleMembers(circleId);
  const isMember = members.some((m) => m.user_id === currentUser.id) || circle?.admin_id === currentUser.id;
  const isAdmin = isCircleAdmin(circleId);
  const activeSession = getSession(circleId);
  const mealWindows = getMealWindows(circleId);

  // Active Vote Session (Phase 6: CircleVote)
  const activeVoteSession =
    getActiveVoteSession(circleId) ||
    voteSessions.find((s) => s.circle_id === circleId) ||
    null;

  // Past orders for this circle
  const circleOrders = useMemo(() => {
    return demoOrders.filter((o) => o.circle_id === circleId);
  }, [demoOrders, circleId]);

  // Modal States
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [finalizeModalOpen, setFinalizeModalOpen] = useState(false);
  const [circleMatchOpen, setCircleMatchOpen] = useState(false);
  const [swiggyCartSyncOpen, setSwiggyCartSyncOpen] = useState(false);
  const [schedulerModalOpen, setSchedulerModalOpen] = useState(false);
  const [voteModalOpen, setVoteModalOpen] = useState(false);
  const [rescueModalOpen, setRescueModalOpen] = useState(false);
  const [reorderModalOrder, setReorderModalOrder] = useState<DemoOrder | null>(null);
  const [activeSectionTab, setActiveSectionTab] = useState<'order' | 'schedule'>('order');
  const [deliveryLocation, setDeliveryLocation] = useState(
    activeSession?.delivery_location || 'Hostel Block C - Ground Floor Reception'
  );
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [copied, setCopied] = useState(false);

  // Real-time Cart Items wrapped in useMemo
  const cartItems = useMemo(() => {
    return activeSession ? getSessionCartItems(activeSession.id) : [];
  }, [activeSession, getSessionCartItems]);

  // Member groupings
  const memberGroups = useMemo(() => {
    const groups = new Map<string, typeof cartItems>();
    for (const item of cartItems) {
      const existing = groups.get(item.user_id) || [];
      existing.push(item);
      groups.set(item.user_id, existing);
    }
    return groups;
  }, [cartItems]);

  // Totals in integer paise
  const subtotalPaise = useMemo(() => {
    return cartItems.reduce((sum, item) => sum + item.item_price_paise * item.quantity, 0);
  }, [cartItems]);

  const totalItemsCount = useMemo(() => {
    return cartItems.reduce((sum, item) => sum + item.quantity, 0);
  }, [cartItems]);

  // Delivery fee rules: free if subtotal > ₹400 (40000 paise)
  const deliveryFeePaise = subtotalPaise > 40000 ? 0 : 3000;
  const platformFeePaise = 500;
  const discountPaise = subtotalPaise > 50000 ? 5000 : 0;
  const grandTotalPaise = subtotalPaise + deliveryFeePaise + platformFeePaise - discountPaise;

  const memberSplits = useMemo(() => {
    return calculateMemberSplit(
      cartItems,
      deliveryFeePaise,
      platformFeePaise,
      discountPaise
    );
  }, [cartItems, deliveryFeePaise, platformFeePaise, discountPaise]);

  // Cutoff Countdown Timer
  const [timeLeftStr, setTimeLeftStr] = useState<string>('25 mins');
  useEffect(() => {
    if (!activeSession?.cutoff_time) return;
    const update = () => {
      const diff = new Date(activeSession.cutoff_time!).getTime() - Date.now();
      if (diff <= 0) {
        setTimeLeftStr('Cutoff reached');
      } else {
        const mins = Math.floor(diff / 60000);
        const secs = Math.floor((diff % 60000) / 1000);
        setTimeLeftStr(`${mins}m ${secs}s`);
      }
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [activeSession?.cutoff_time]);

  if (!isAuthenticated) {
    return null;
  }

  if (!circle) {
    return (
      <div className="max-w-md mx-auto py-20 text-center space-y-3">
        <h2 className="text-xl font-bold text-charcoal-900 dark:text-white">Circle Not Found</h2>
        <p className="text-xs text-charcoal-500 dark:text-slate-400">
          This circle could not be found in your account or has not been loaded yet.
        </p>
        <Link href="/dashboard" className="text-swiggy-orange font-bold text-sm mt-2 inline-block">
          Return to Dashboard
        </Link>
      </div>
    );
  }

  if (!isMember) {
    return (
      <div className="max-w-md mx-auto py-20 px-4 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-extrabold text-charcoal-900 dark:text-white">
          Circle Membership Required
        </h2>
        <p className="text-xs text-charcoal-500 dark:text-slate-400">
          Only members of <strong>{circle.name}</strong> can access its live group cart and voting room.
        </p>
        <div className="flex flex-wrap justify-center gap-2.5 pt-2">
          <Button
            size="sm"
            onClick={async () => {
              await joinCircle(circle.id, circle.invite_code);
            }}
            className="rounded-xl text-xs font-bold"
          >
            Join with Invite ({circle.invite_code})
          </Button>
          <Link href="/dashboard">
            <Button variant="outline" size="sm" className="rounded-xl text-xs font-bold">
              Back to Dashboard
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  const inviteLink = `${typeof window !== 'undefined' ? window.location.origin : ''}/join/${circle.invite_code}`;

  const copyInvite = () => {
    navigator.clipboard.writeText(inviteLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleFinalize = () => {
    if (!activeSession) return;
    try {
      const newOrder = finalizeSession(
        activeSession.id,
        deliveryLocation,
        deliveryNotes
      );

      confetti({
        particleCount: 100,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#FC8019', '#00A343', '#171717', '#FFD700'],
      });

      setFinalizeModalOpen(false);
      router.push(`/circles/${circleId}/orders/${newOrder.id}`);
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'Error finalizing order';
      alert(errMsg);
    }
  };

  const circleRescueIssue =
    activeRescueIssue && activeRescueIssue.circle_id === circleId ? activeRescueIssue : null;

  const openRescueModal = () => {
    if (!circleRescueIssue) {
      const scenarios = getJudgeDemoScenarios(circleId);
      const demo = scenarios.dietary_conflict;
      const vegProfile = members.find((m) => m.profile.dietary_pref === 'VEG')?.profile;
      triggerOrderRescue(
        demo.scenario,
        {
          id: demo.original_dish_id,
          name: demo.original_dish_name,
          price_paise: demo.original_price_paise,
        },
        demo.reason,
        true,
        {
          circleId,
          affectedUser: vegProfile,
          restaurantId: activeSession?.restaurant_id,
        }
      );
    }
    setRescueModalOpen(true);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* 1. Circle Header Banner */}
      <div className="rounded-3xl glass-card p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-14 h-14 rounded-2xl glass-pill flex items-center justify-center text-2xl flex-shrink-0">
              {circle.emoji || '🍱'}
            </div>

            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-black text-charcoal-900 dark:text-white tracking-tight">
                  {circle.name}
                </h1>
                <Badge variant="outline" size="sm">
                  {circle.type}
                </Badge>
                <Badge variant="orange" size="sm">
                  ₹{circle.preferred_budget}/meal
                </Badge>
              </div>

              <p className="text-xs text-charcoal-500 dark:text-zinc-400 font-medium">
                {circle.college} • {members.length} Members
              </p>

              <p className="text-xs text-charcoal-600 dark:text-zinc-400 max-w-2xl leading-relaxed">
                {circle.description || 'Active campus group for coordinating meals.'}
              </p>
            </div>
          </div>

          {/* Minimal Top Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              onClick={() => setCircleMatchOpen(true)}
              className="rounded-full gap-1.5 text-xs font-bold h-9 px-4 shadow-md shadow-orange-500/20 bg-gradient-to-r from-swiggy-orange to-orange-600 hover:from-orange-500 hover:to-orange-600 text-white border-none"
            >
              <Sparkles className="w-3.5 h-3.5 text-white" />
              <span>Find Meal</span>
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setVoteModalOpen(true)}
              className={`glass-pill rounded-full gap-1.5 text-xs font-bold h-9 px-3.5 ${
                activeVoteSession?.status === 'active'
                  ? 'border-swiggy-orange text-swiggy-orange'
                  : 'text-charcoal-700 dark:text-zinc-200'
              }`}
            >
              <Vote className="w-3.5 h-3.5 text-swiggy-orange" />
              <span>Vote</span>
              {activeVoteSession?.status === 'active' && (
                <span className="w-1.5 h-1.5 rounded-full bg-swiggy-orange animate-ping" />
              )}
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setInviteModalOpen(true)}
              className="glass-pill rounded-full gap-1.5 text-xs font-bold h-9 px-3.5 text-charcoal-700 dark:text-zinc-200"
            >
              <Share2 className="w-3.5 h-3.5 text-swiggy-orange" />
              <span>Invite</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Segmented Section Switcher */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="inline-flex items-center p-1 rounded-full glass-pill">
          <button
            type="button"
            onClick={() => setActiveSectionTab('order')}
            className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all ${
              activeSectionTab === 'order'
                ? 'bg-swiggy-orange text-white shadow-sm'
                : 'text-charcoal-600 dark:text-zinc-300 hover:text-charcoal-900 dark:hover:text-white'
            }`}
          >
            Group Order & Cart
          </button>
          <button
            type="button"
            onClick={() => setActiveSectionTab('schedule')}
            className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all ${
              activeSectionTab === 'schedule'
                ? 'bg-swiggy-orange text-white shadow-sm'
                : 'text-charcoal-600 dark:text-zinc-300 hover:text-charcoal-900 dark:hover:text-white'
            }`}
          >
            Schedule, Pools & Tools
          </button>
        </div>

        {!activeSession && activeSectionTab === 'order' && (
          <Link href={`/circles/${circleId}/restaurants`}>
            <Button size="sm" variant="outline" className="glass-pill rounded-full gap-1.5 text-xs font-bold h-8 px-3.5 text-charcoal-700 dark:text-zinc-200">
              <Utensils className="w-3.5 h-3.5 text-swiggy-orange" />
              <span>Browse Restaurants</span>
            </Button>
          </Link>
        )}
      </div>

      {activeSectionTab === 'schedule' && (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <CampusPoolWidget
              circleId={circleId}
              circleName={circle.name}
              onProposePool={() => {}}
            />
            <TimetableSyncWidget />
          </div>
          <div className="rounded-3xl glass-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/15 flex items-center justify-center text-swiggy-orange">
                <LifeBuoy className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-charcoal-900 dark:text-white">Order Rescue AI</h3>
                <p className="text-xs text-charcoal-500 dark:text-zinc-400">
                  Item out of stock or delayed? Get instant replacement dishes for your squad.
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={openRescueModal}
              className="glass-pill rounded-full gap-1.5 text-xs font-bold h-9 px-4 text-amber-700 dark:text-amber-300"
            >
              <LifeBuoy className="w-3.5 h-3.5 text-swiggy-orange" />
              <span>Open Order Rescue</span>
            </Button>
          </div>
        </div>
      )}

      {/* Active Order Rescue Notification Banner */}
      {circleRescueIssue && (
        <div className="p-4 rounded-2xl bg-gradient-to-r from-red-50 via-amber-50 to-orange-50 dark:from-red-950/40 dark:via-amber-950/30 dark:to-orange-950/30 border border-amber-300 dark:border-amber-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-2.5 text-xs text-charcoal-800 dark:text-slate-200">
            <span className="w-8 h-8 rounded-xl bg-swiggy-orange text-white flex items-center justify-center font-black shrink-0">
              <LifeBuoy className="w-4 h-4" />
            </span>
            <div>
              <p className="font-black text-charcoal-900 dark:text-white">
                Order Rescue Needed for {circleRescueIssue.user_name}
              </p>
              <p className="text-[11px] text-charcoal-600 dark:text-slate-300 line-clamp-1">
                {circleRescueIssue.reason}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="primary"
              size="sm"
              onClick={() => setRescueModalOpen(true)}
              className="font-bold text-xs rounded-xl bg-swiggy-orange hover:bg-orange-600"
            >
              Review Alternatives
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => dismissRescueIssue(circleRescueIssue.id)}
              className="text-xs rounded-xl"
            >
              Dismiss
            </Button>
          </div>
        </div>
      )}

      {/* 2. Main Content Grid: 8 Cols (Active Order & Cart) + 4 Cols (Members Panel) */}
      {activeSectionTab === 'order' && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column (8 cols): Ordering Session & Shared Cart */}
        <div className="lg:col-span-8 space-y-6">
          {/* Active Ordering Session Card (OrderReadinessDashboard) */}
          {activeSession ? (
            <OrderReadinessDashboard
              session={activeSession}
              circleId={circleId}
              members={members}
              isAdmin={isAdmin}
              timeLeftStr={timeLeftStr}
              subtotalPaise={subtotalPaise}
              onOpenFinalizeModal={() => setFinalizeModalOpen(true)}
            />
          ) : (
            <div className="rounded-3xl glass-card p-8 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-orange-500/20 to-amber-500/10 border border-orange-500/25 text-swiggy-orange flex items-center justify-center mx-auto">
                <Utensils className="w-6 h-6" strokeWidth={1.75} />
              </div>
              <div>
                <h3 className="font-extrabold text-lg text-charcoal-900 dark:text-white">
                  No Active Ordering Session
                </h3>
                <p className="text-xs text-charcoal-500 dark:text-slate-400 max-w-sm mx-auto mt-1">
                  Ready for lunch, dinner, or midnight bites? Launch a group session with your circle.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <Link href={`/circles/${circleId}/restaurants`}>
                  <Button size="md" className="rounded-2xl font-bold text-xs gap-2 shadow-highlight">
                    <Utensils className="w-4 h-4" />
                    <span>Choose Restaurant & Start Session</span>
                  </Button>
                </Link>
                {isAdmin && (
                  <Button
                    size="md"
                    variant="outline"
                    onClick={() => setSchedulerModalOpen(true)}
                    className="rounded-2xl font-bold text-xs gap-1.5 border-orange-200 dark:border-orange-500/30 bg-orange-50/50 dark:bg-orange-500/10 text-swiggy-dark dark:text-orange-300"
                  >
                    <Calendar className="w-4 h-4 text-swiggy-orange" />
                    <span>Schedule Meal Window</span>
                  </Button>
                )}
                {circleOrders.length > 0 && (
                  <Button
                    size="md"
                    variant="outline"
                    onClick={() => setReorderModalOrder(circleOrders[0])}
                    className="rounded-2xl font-bold text-xs gap-1.5"
                  >
                    <RotateCcw className="w-4 h-4 text-swiggy-orange" />
                    <span>Reorder Past Meal</span>
                  </Button>
                )}
              </div>

              {/* Scheduled Meal Windows Card */}
              {mealWindows.length > 0 && (
                <div className="rounded-2xl bg-gradient-to-r from-orange-50/70 via-white to-orange-50/70 dark:from-slate-800 dark:via-slate-800/80 dark:to-slate-800 border border-orange-200/80 dark:border-slate-700 p-4 text-left space-y-3 mt-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider text-swiggy-orange flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5" />
                      Recurring Campus Meal Windows ({mealWindows.length})
                    </span>
                    <Badge variant="orange" size="sm">{circle.college}</Badge>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {mealWindows.map((mw) => (
                      <div key={mw.id} className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-charcoal-100 dark:border-slate-700 shadow-xs flex items-center justify-between">
                        <div>
                          <p className="text-xs font-bold text-charcoal-900 dark:text-white flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-swiggy-orange shrink-0" />
                            <span>{mw.title}</span>
                          </p>
                          <p className="text-[10px] text-charcoal-500 dark:text-slate-400 mt-0.5 capitalize">
                            {mw.target_time} IST • {mw.recurrence} • {mw.pickup_point}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 3. The Shared Group Cart */}
          <div className="rounded-3xl glass-card p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-charcoal-100 dark:border-white/10">
              <div>
                <h2 className="text-xl font-extrabold text-charcoal-900 dark:text-white tracking-tight flex items-center gap-2">
                  <ShoppingBag className="w-5 h-5 text-swiggy-orange" />
                  Shared Circle Cart
                </h2>
                <p className="text-xs text-charcoal-500 dark:text-slate-400">
                  Real-time cross-member synchronized food selections
                </p>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-3">
                {activeSession && cartItems.length > 0 && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setSwiggyCartSyncOpen(true)}
                    className="rounded-xl border-orange-200 dark:border-orange-500/30 text-swiggy-dark dark:text-orange-300 font-bold text-xs gap-1.5 hover:bg-orange-50 dark:hover:bg-orange-500/10"
                    title="Sync collaborative items to Swiggy Cart via Food MCP schema"
                  >
                    <ShoppingBag className="w-3.5 h-3.5 text-swiggy-orange" />
                    <span>Sync to Swiggy 🛒</span>
                  </Button>
                )}
                <div className="text-right">
                  <span className="text-xs text-charcoal-400 dark:text-slate-400 font-semibold">
                    {totalItemsCount} {totalItemsCount === 1 ? 'dish' : 'dishes'}
                  </span>
                  <p className="text-xl font-black text-charcoal-900 dark:text-white">
                    {formatPaise(subtotalPaise)}
                  </p>
                </div>
              </div>
            </div>

            {/* Delivery Savings Progress Banner */}
            <div className="p-3.5 rounded-2xl bg-gradient-to-r from-emerald-50 to-teal-50 dark:from-emerald-950/40 dark:to-teal-950/40 border border-emerald-200 dark:border-emerald-800/60 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300">
                <TrendingDown className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                {subtotalPaise > 40000 ? (
                  <span className="font-bold">
                    ₹400 Group Pool Threshold Reached (Delivery Fee Waived)
                  </span>
                ) : (
                  <span>
                    Add <strong>{formatRupees(Math.ceil((40000 - subtotalPaise) / 100))}</strong> more
                    to unlock <strong>FREE Delivery</strong> for the whole circle!
                  </span>
                )}
              </div>
              <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">₹400 Pool</span>
            </div>

            {/* Empty State */}
            {cartItems.length === 0 ? (
              <div className="py-12 text-center space-y-3">
                <p className="text-3xl">🛒</p>
                <h4 className="font-bold text-sm text-charcoal-800 dark:text-slate-200">Your group cart is empty</h4>
                <p className="text-xs text-charcoal-500 dark:text-slate-400 max-w-xs mx-auto">
                  Browse the menu and add dishes. Your circle mates will see your selections live.
                </p>
                {activeSession && (
                  <Link
                    href={`/circles/${circleId}/restaurants/${activeSession.restaurant_id}`}
                  >
                    <Button size="sm" className="rounded-xl text-xs font-bold mt-2">
                      Browse Menu
                    </Button>
                  </Link>
                )}
              </div>
            ) : (
              /* Member-by-Member Breakdown Cards with Smart Budget Guardrails */
              <div className="space-y-6">
                {Array.from(memberGroups.entries()).map(([userId, userItems]) => {
                  const isCurrentMember = userId === currentUser.id;
                  const firstItem = userItems[0];
                  const memberSubtotal = userItems.reduce(
                    (s, i) => s + i.item_price_paise * i.quantity,
                    0
                  );
                  const memberProfile = members.find((m) => m.user_id === userId)?.profile;
                  const memberBudgetPaise = (memberProfile?.preferred_budget || circle.preferred_budget || 200) * 100;

                  const activeMembersCount = Math.max(memberGroups.size, 1);
                  const estPlatformFeeSharePaise = Math.round(platformFeePaise / activeMembersCount);
                  const estTotalPaise = memberSubtotal + estPlatformFeeSharePaise;
                  const remainingBudgetPaise = memberBudgetPaise - estTotalPaise;
                  const isOverBudget = remainingBudgetPaise < 0;
                  const budgetUtilizationPct = Math.round((estTotalPaise / memberBudgetPaise) * 100);
                  const isApproachingBudget = !isOverBudget && budgetUtilizationPct >= 80;

                  return (
                    <div
                      key={userId}
                      className={`rounded-2xl border p-4 transition ${
                        isCurrentMember
                          ? 'border-orange-200 dark:border-orange-500/40 bg-orange-50/30 dark:bg-orange-500/10'
                          : 'border-charcoal-100 dark:border-slate-800 bg-[#FAFAF8] dark:bg-slate-800/60'
                      }`}
                    >
                      {/* Member Header & Smart Budget Guardrails */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-charcoal-100 dark:border-slate-700 mb-3 gap-2">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full overflow-hidden relative border border-white dark:border-slate-700 shadow-xs">
                            <Image
                              src={firstItem.user_avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100'}
                              alt={firstItem.user_name}
                              width={32}
                              height={32}
                              className="object-cover"
                              unoptimized
                            />
                          </div>
                          <div>
                            <p className="text-xs font-bold text-charcoal-900 dark:text-white flex items-center gap-1.5">
                              {firstItem.user_name}
                              {isCurrentMember && (
                                <span className="text-[10px] bg-swiggy-light dark:bg-orange-500/20 text-swiggy-dark dark:text-orange-300 px-1.5 py-0.2 rounded-full font-bold">
                                  You
                                </span>
                              )}
                            </p>
                            <p className="text-[10px] text-charcoal-500 dark:text-slate-400">
                              {userItems.reduce((s, i) => s + i.quantity, 0)} items • Budget: {formatPaise(memberBudgetPaise)} • Est. Fee: {formatPaise(estPlatformFeeSharePaise)}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-col sm:items-end gap-1">
                          <div className="flex items-center gap-2 flex-wrap justify-end">
                            {isOverBudget ? (
                              <span className="text-[10px] font-black text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/40 px-2 py-0.5 rounded-full flex items-center gap-1">
                                <span>⛔</span> Over Budget by {formatPaise(Math.abs(remainingBudgetPaise))}
                              </span>
                            ) : isApproachingBudget ? (
                              <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/40 px-2 py-0.5 rounded-full flex items-center gap-1">
                                <span>⚠️</span> Approaching Limit ({formatPaise(remainingBudgetPaise)} left)
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/40 px-2 py-0.5 rounded-full flex items-center gap-1">
                                <span>✓</span> Safe ({formatPaise(remainingBudgetPaise)} left)
                              </span>
                            )}
                            <span className="font-black text-xs text-charcoal-900 dark:text-white">
                              Est. {formatPaise(estTotalPaise)}
                            </span>
                          </div>
                          <span className="text-[9px] text-charcoal-400 dark:text-slate-400 self-end">
                            (Dishes: {formatPaise(memberSubtotal)} + Fee: {formatPaise(estPlatformFeeSharePaise)})
                          </span>
                        </div>
                      </div>

                      {/* Dishes List */}
                      <div className="space-y-2">
                        {userItems.map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center justify-between py-1 text-xs"
                          >
                            <div className="flex items-center gap-2">
                              {item.item_is_veg ? (
                                <span className="veg-icon !w-3 !h-3 scale-75" />
                              ) : (
                                <span className="non-veg-icon !w-3 !h-3 scale-75" />
                              )}
                              <div>
                                <p className="font-semibold text-charcoal-800 dark:text-slate-200">
                                  {item.item_name}
                                </p>
                                {item.customization && (
                                  <p className="text-[10px] text-charcoal-400 dark:text-slate-400 italic">
                                    &quot;{item.customization}&quot;
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-3">
                              <span className="font-semibold text-charcoal-600 dark:text-slate-300">
                                {formatPaise(item.item_price_paise * item.quantity)}
                              </span>

                              {/* Interactive controls for own items if open (strict member ownership) */}
                              {isCurrentMember && activeSession?.status === 'open' ? (
                                <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-charcoal-200 dark:border-slate-700 rounded-lg p-0.5 shadow-xs">
                                  <button
                                    onClick={() => updateCartQuantity(item.id, -1)}
                                    className="p-1 hover:bg-charcoal-100 dark:hover:bg-slate-800 rounded text-charcoal-600 dark:text-slate-300"
                                    aria-label="Decrease quantity"
                                  >
                                    <Minus className="w-3 h-3" />
                                  </button>
                                  <span className="px-1 font-bold text-xs min-w-[14px] text-center text-charcoal-900 dark:text-white">
                                    {item.quantity}
                                  </span>
                                  <button
                                    onClick={() => updateCartQuantity(item.id, 1)}
                                    className="p-1 hover:bg-charcoal-100 dark:hover:bg-slate-800 rounded text-charcoal-600 dark:text-slate-300"
                                    aria-label="Increase quantity"
                                  >
                                    <Plus className="w-3 h-3" />
                                  </button>
                                </div>
                              ) : (
                                <span className="text-[11px] font-bold text-charcoal-500 dark:text-slate-300 bg-white dark:bg-slate-900 px-2 py-0.5 rounded border border-charcoal-200 dark:border-slate-700">
                                  ×{item.quantity}
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Split Breakdown Summary Table */}
            {cartItems.length > 0 && (
              <div className="mt-6 pt-5 border-t border-charcoal-100 dark:border-slate-800 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-charcoal-500 dark:text-slate-400">
                  Itemized Individual Split (Integer Paise Calculation)
                </h4>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-charcoal-100 dark:border-slate-800 text-charcoal-400 font-semibold">
                        <th className="pb-2">Member</th>
                        <th className="pb-2 text-center">Items</th>
                        <th className="pb-2 text-right">Subtotal</th>
                        <th className="pb-2 text-right">Individual Share</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-charcoal-100/60 dark:divide-slate-800 font-medium text-charcoal-800 dark:text-slate-200">
                      {memberSplits.map((split) => (
                        <tr key={split.user_id}>
                          <td className="py-2 flex items-center gap-2">
                            <span>{split.user_name}</span>
                            {split.user_id === currentUser.id && (
                              <Badge variant="orange" size="sm" className="text-[9px] py-0">
                                You
                              </Badge>
                            )}
                          </td>
                          <td className="py-2 text-center">{split.items_count}</td>
                          <td className="py-2 text-right font-mono">
                            {formatPaise(split.subtotal_paise)}
                          </td>
                          <td className="py-2 text-right font-mono font-bold text-swiggy-orange">
                            {formatPaise(split.share_paise)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Bill Breakdown Totals */}
                <div className="pt-3 border-t border-charcoal-100 dark:border-slate-800 space-y-1.5 text-xs text-charcoal-600 dark:text-slate-400">
                  <div className="flex justify-between">
                    <span>Group Food Subtotal</span>
                    <span className="font-mono">{formatPaise(subtotalPaise)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Delivery Fee</span>
                    <span className="font-mono">
                      {deliveryFeePaise === 0 ? (
                        <strong className="text-emerald-600 dark:text-emerald-400">FREE</strong>
                      ) : (
                        formatPaise(deliveryFeePaise)
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Campus Platform Fee</span>
                    <span className="font-mono">{formatPaise(platformFeePaise)}</span>
                  </div>
                  {discountPaise > 0 && (
                    <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-semibold">
                      <span>Circle Group Discount</span>
                      <span className="font-mono">-{formatPaise(discountPaise)}</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-2 border-t border-charcoal-200 dark:border-slate-700 text-sm font-black text-charcoal-900 dark:text-white">
                    <span>Total Group Amount</span>
                    <span className="font-mono">{formatPaise(grandTotalPaise)}</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Column (4 cols): Members Panel, Quick Invite & Past Orders */}
        <div className="lg:col-span-4 space-y-6">
          {/* Members Panel */}
          <div className="rounded-3xl glass-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-base text-charcoal-900 dark:text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-swiggy-orange" />
                Circle Members ({members.length})
              </h3>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setInviteModalOpen(true)}
                className="text-xs font-bold text-swiggy-orange p-1 hover:bg-swiggy-light dark:hover:bg-orange-500/10"
              >
                + Invite
              </Button>
            </div>

            <div className="space-y-3">
              {members.map((m) => {
                const isYou = m.user_id === currentUser.id;
                return (
                  <div
                    key={m.id}
                    className="flex items-center justify-between p-2.5 rounded-2xl bg-white/60 dark:bg-white/[0.04] border border-charcoal-100 dark:border-white/10"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-full overflow-hidden relative border border-white dark:border-slate-700 shadow-xs">
                        <Image
                          src={m.profile.avatar_url || ''}
                          alt={m.profile.full_name}
                          width={36}
                          height={36}
                          className="object-cover"
                          unoptimized
                        />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-charcoal-900 dark:text-white flex items-center gap-1.5">
                          {m.profile.full_name}
                          {isYou && (
                            <span className="text-[10px] text-swiggy-orange font-bold">(You)</span>
                          )}
                        </p>
                        <p className="text-[10px] text-charcoal-500 dark:text-slate-400">
                          {m.profile.academic_year}
                        </p>
                      </div>
                    </div>

                    <div className="text-right">
                      <Badge
                        variant={m.profile.dietary_pref === 'VEG' ? 'success' : 'default'}
                        size="sm"
                        className="text-[9px] py-0 px-1.5"
                      >
                        {m.profile.dietary_pref}
                      </Badge>
                      <p className="text-[10px] text-charcoal-400 dark:text-slate-400 mt-0.5">
                        {m.role === 'admin' ? 'Admin' : 'Member'}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Quick Invite Box */}
          <div className="rounded-3xl bg-gradient-to-br from-orange-50 to-amber-50 dark:from-orange-950/40 dark:to-amber-950/40 border border-orange-200 dark:border-orange-900/50 p-6 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-swiggy-dark dark:text-orange-300">
              <Share2 className="w-4 h-4 text-swiggy-orange" />
              <span>Share Invite Code</span>
            </div>
            <p className="text-xs text-charcoal-600 dark:text-slate-400">
              Mates can join directly with this code on the dashboard or by opening your invite link.
            </p>
            <div className="flex items-center justify-between bg-white dark:bg-slate-900 rounded-2xl p-2.5 border border-orange-200 dark:border-slate-700">
              <span className="font-mono text-base font-black tracking-widest text-swiggy-orange ml-2">
                {circle.invite_code}
              </span>
              <Button size="sm" variant="soft" onClick={copyInvite} className="text-xs font-bold">
                {copied ? 'Copied!' : 'Copy Code'}
              </Button>
            </div>
          </div>

          {/* Past Circle Orders & One-Click Reorder */}
          {circleOrders.length > 0 && (
            <div className="rounded-3xl glass-card p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-extrabold text-sm text-charcoal-900 dark:text-white flex items-center gap-1.5">
                  <RotateCcw className="w-4 h-4 text-swiggy-orange" />
                  Past Circle Orders
                </h3>
                <span className="text-[11px] text-charcoal-400 dark:text-slate-400">
                  {circleOrders.length} order{circleOrders.length > 1 ? 's' : ''}
                </span>
              </div>

              <div className="space-y-3">
                {circleOrders.slice(0, 3).map((o) => (
                  <div
                    key={o.id}
                    className="p-3 rounded-2xl bg-charcoal-50 dark:bg-slate-800/80 border border-charcoal-100 dark:border-slate-700 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-charcoal-900 dark:text-white">{o.restaurant_name}</span>
                      <span className="font-black text-charcoal-800 dark:text-slate-200">{formatPaise(o.total_paise)}</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-charcoal-500 dark:text-slate-400">
                      <span>{o.order_code} • {o.total_items_count} items</span>
                      <Button
                        size="sm"
                        variant="soft"
                        onClick={() => setReorderModalOrder(o)}
                        className="text-[10px] py-1 px-2.5 font-bold rounded-lg gap-1"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Reorder
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
      )}

      {/* 4. Invite Modal */}
      <Modal
        isOpen={inviteModalOpen}
        onClose={() => setInviteModalOpen(false)}
        title={`Invite to ${circle.name}`}
        description="Share this link or code with your campus friends so they can add food to the circle cart."
      >
        <div className="space-y-4 pt-2">
          <div className="rounded-2xl bg-charcoal-50 dark:bg-slate-800 p-4 border border-charcoal-200 dark:border-slate-700 text-center space-y-1">
            <p className="text-xs font-semibold text-charcoal-500 dark:text-slate-400 uppercase tracking-wider">
              6-Letter Invite Code
            </p>
            <p className="text-3xl font-black font-mono tracking-widest text-swiggy-orange">
              {circle.invite_code}
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-charcoal-700 dark:text-slate-300">
              Direct Invitation Link
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={inviteLink}
                className="w-full px-3 py-2 text-xs rounded-xl border border-charcoal-200 dark:border-slate-700 bg-charcoal-50 dark:bg-slate-800 font-mono text-charcoal-700 dark:text-slate-300"
              />
              <Button
                size="sm"
                variant={copied ? 'secondary' : 'primary'}
                onClick={copyInvite}
                className="flex-shrink-0 text-xs font-bold"
              >
                {copied ? <Check className="w-3.5 h-3.5 mr-1" /> : <Copy className="w-3.5 h-3.5 mr-1" />}
                {copied ? 'Copied' : 'Copy'}
              </Button>
            </div>
          </div>
        </div>
      </Modal>

      {/* 5. Finalize Demo Order Modal */}
      <Modal
        isOpen={finalizeModalOpen}
        onClose={() => setFinalizeModalOpen(false)}
        title="Confirm & Finalize Group Order"
        description="This will lock the cart, calculate itemized receipts for each student, and submit the simulated campus order."
      >
        <div className="space-y-4 pt-2">
          <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 space-y-1">
            <p className="font-bold flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              Demo Order — No Payment Taken
            </p>
            <p>
              This is a prototype simulation for the competition. No UPI transaction or real financial deduction will occur.
            </p>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-charcoal-700 dark:text-slate-300">
              Campus Delivery Location
            </label>
            <input
              type="text"
              value={deliveryLocation}
              onChange={(e) => setDeliveryLocation(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-charcoal-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-charcoal-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-swiggy-orange font-medium"
              required
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-charcoal-700 dark:text-slate-300">
              Delivery Notes for Driver
            </label>
            <input
              type="text"
              value={deliveryNotes}
              onChange={(e) => setDeliveryNotes(e.target.value)}
              placeholder="e.g. Call me upon arrival at the campus delivery point"
              className="w-full px-3.5 py-2.5 rounded-xl border border-charcoal-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-charcoal-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-swiggy-orange font-medium"
            />
          </div>

          <div className="pt-2 flex gap-2">
            <Button
              variant="outline"
              size="md"
              className="flex-1 rounded-xl text-xs font-bold"
              onClick={() => setFinalizeModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              size="md"
              className="flex-1 rounded-xl text-xs font-bold shadow-md"
              onClick={handleFinalize}
            >
              Confirm Simulated Order
            </Button>
          </div>
        </div>
      </Modal>

      {/* 6. CircleMatch AI Modal */}
      <CircleMatchModal
        isOpen={circleMatchOpen}
        onClose={() => setCircleMatchOpen(false)}
        circleId={circleId}
      />

      {/* 7. One-Click Squad Reorder Modal */}
      {reorderModalOrder && (
        <ReorderModal
          isOpen={Boolean(reorderModalOrder)}
          onClose={() => setReorderModalOrder(null)}
          order={reorderModalOrder}
          circleId={circleId}
        />
      )}

      {/* 8. Swiggy Food MCP Cart Sync Modal */}
      {activeSession && (
        <SwiggyCartSyncModal
          isOpen={swiggyCartSyncOpen}
          onClose={() => setSwiggyCartSyncOpen(false)}
          restaurantId={activeSession.restaurant_id}
          restaurantName={activeSession.restaurant_name}
          cartItems={cartItems}
          circleId={circleId}
        />
      )}

      {/* 9. Recurring Meal Window Scheduler Modal */}
      <MealWindowSchedulerModal
        isOpen={schedulerModalOpen}
        onClose={() => setSchedulerModalOpen(false)}
        circleId={circleId}
      />

      {/* 10. CircleVote — The Decision Room */}
      <CircleVoteModal
        isOpen={voteModalOpen}
        onClose={() => setVoteModalOpen(false)}
        session={activeVoteSession}
        currentUser={currentUser}
        isAdmin={isAdmin}
        restaurants={restaurants}
        onStartVoteSession={(candidateIds, cutoffMins, pollTitle) => {
          startCircleVote(circleId, candidateIds, cutoffMins, pollTitle);
        }}
        onCastVote={(optionId) => {
          if (activeVoteSession) {
            castCircleVote(activeVoteSession.id, optionId);
          }
        }}
        onFinalizeVote={(sessionId) => {
          const finalized = finalizeCircleVote(sessionId);
          if (finalized.winning_restaurant_id) {
            applyVoteWinnerToSession(activeSession?.id || '', finalized.id);
          }
        }}
        onSelectWinningRestaurant={(restId) => {
          if (activeVoteSession) {
            applyVoteWinnerToSession(activeSession?.id || '', activeVoteSession.id);
          }
          router.push(`/circles/${circleId}/restaurants/${restId}`);
        }}
      />

      {/* 11. Order Rescue AI Modal */}
      <OrderRescueModal
        isOpen={rescueModalOpen}
        onClose={() => setRescueModalOpen(false)}
        issue={circleRescueIssue}
        currentUser={currentUser}
        isAdmin={isAdmin}
        restaurantName={activeSession?.restaurant_name || restaurants[0]?.name}
        onAcceptReplacement={(issue, alternative) => {
          acceptRescueReplacement(issue, alternative);
          setRescueModalOpen(false);
          confetti({ particleCount: 60, spread: 60 });
        }}
        onDismiss={(issueId) => {
          dismissRescueIssue(issueId);
          setRescueModalOpen(false);
        }}
        onTriggerDemoScenario={(scenarioKey) => {
          const scenarios = getJudgeDemoScenarios(circleId);
          const chosen = scenarios[scenarioKey];
          if (chosen) {
            const vegMember = members.find((m) => m.profile.dietary_pref === 'VEG')?.profile;
            const regularMember = members.find((m) => m.profile.id !== vegMember?.id)?.profile || currentUser;
            triggerOrderRescue(
              chosen.scenario,
              {
                id: chosen.original_dish_id,
                name: chosen.original_dish_name,
                price_paise: chosen.original_price_paise,
              },
              chosen.reason,
              true,
              {
                circleId,
                affectedUser: scenarioKey === 'dietary_conflict' ? vegMember : regularMember,
                restaurantId: activeSession?.restaurant_id,
              }
            );
          }
        }}
      />
    </div>
  );
}
