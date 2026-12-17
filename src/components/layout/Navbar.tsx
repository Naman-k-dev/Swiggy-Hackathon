'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useApp } from '@/lib/store/demo-context';
import {
  ShoppingBag,
  Menu,
  X,
  Sun,
  Moon,
  Users,
  LayoutDashboard,
  Compass,
  User,
  Lock,
  LogOut,
  Plus,
} from 'lucide-react';
import { Button } from '@/components/ui/button';

export function Navbar() {
  const pathname = usePathname();
  const {
    currentUser,
    isAuthenticated,
    logout,
    getUserCircles,
    getSession,
    cartItems,
    theme,
    toggleTheme,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('home');
  const [scrolled, setScrolled] = useState(false);

  const isHome = pathname === '/';
  const isHeroGlass = isHome && !scrolled;

  React.useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  React.useEffect(() => {
    const updateActiveTab = () => {
      const hash = window.location.hash;
      if (hash === '#circles') setActiveTab('circles');
      else if (hash === '#orders') setActiveTab('orders');
      else if (hash === '#buddymatch') setActiveTab('explore');
      else if (hash === '#security' || hash === '#privacy') setActiveTab('profile');
      else setActiveTab('home');
    };
    updateActiveTab();
    window.addEventListener('hashchange', updateActiveTab);
    return () => window.removeEventListener('hashchange', updateActiveTab);
  }, []);

  // Handle specialized navigation actions
  const handleNavLinkClick = (e: React.MouseEvent, linkId: string, href: string) => {
    setActiveTab(linkId);
    // For Explore and Profile, trigger specific modals if on dashboard
    if (pathname === '/dashboard') {
      if (linkId === 'explore') {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('open-buddymatch'));
        setMobileMenuOpen(false);
        return;
      }
      if (linkId === 'profile') {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('open-security'));
        setMobileMenuOpen(false);
        return;
      }
      if (linkId === 'circles' || linkId === 'orders') {
        e.preventDefault();
        const el = document.getElementById(linkId);
        if (el) el.scrollIntoView({ behavior: 'smooth' });
        window.history.pushState(null, '', href);
        setMobileMenuOpen(false);
        return;
      }
    }

    // For mobile menu, close it after any link click
    if (mobileMenuOpen) {
      setMobileMenuOpen(false);
    }
  };

  // Check if any joined circle has an ongoing session
  const userCircles = getUserCircles();
  const activeCircle = userCircles.find((c) => Boolean(getSession(c.id))) || userCircles[0];
  const activeSession = activeCircle ? getSession(activeCircle.id) : null;
  const activeCartCount = activeSession
    ? cartItems.filter((i) => i.session_id === activeSession.id).length
    : 0;

  // 5 core student navigation sections with unique ids/keys
  const navLinks = [
    { id: 'home', label: 'Home', href: '/dashboard', icon: LayoutDashboard },
    { id: 'circles', label: 'Circles', href: '/dashboard#circles', icon: Users },
    { id: 'orders', label: 'Orders', href: '/dashboard#orders', icon: ShoppingBag },
    { id: 'explore', label: 'Explore', href: '/dashboard#buddymatch', icon: Compass },
    { id: 'profile', label: 'Profile', href: '/dashboard#security', icon: User },
  ];

  // Check if user is admin of any circle (organizer-level access)
  const isAdmin = userCircles.some((c) => c.admin_id === currentUser?.id);

  return (
    <>
      <header
        className={`${isHome ? 'fixed top-0 left-0 right-0' : 'sticky top-0'
          } z-40 pointer-events-none px-3 sm:px-6 pt-3 pb-1 transition-all duration-300`}
      >
        <div
          className={`pointer-events-auto max-w-6xl mx-auto rounded-full px-3 sm:px-5 backdrop-blur-3xl backdrop-saturate-150 ring-1 transition-all duration-300 ${isHeroGlass
            ? 'bg-gradient-to-b from-white/45 via-white/30 to-white/20 border border-white/60 ring-white/35 shadow-[0_8px_32px_rgba(0,0,0,0.08),inset_0_1px_1px_rgba(255,255,255,0.75)]'
            : 'bg-gradient-to-b from-white/85 via-white/70 to-white/60 dark:from-zinc-900/75 dark:via-zinc-900/65 dark:to-zinc-950/75 border border-white/55 dark:border-white/15 ring-black/5 dark:ring-white/[0.06] shadow-[0_10px_36px_rgba(0,0,0,0.12),inset_0_1px_1px_rgba(255,255,255,0.45)] dark:shadow-[0_12px_36px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.1)]'
            }`}
          style={{
            backdropFilter: 'blur(28px) saturate(180%)',
            WebkitBackdropFilter: 'blur(28px) saturate(180%)',
          }}
        >
          <div className="flex items-center justify-between h-12 sm:h-[52px]">
            {/* Brand Logo */}
            <div className="flex items-center gap-3">
              <Link href="/dashboard" className="flex items-center gap-2 group pl-1">
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-gradient-to-br from-swiggy-orange to-orange-600 flex items-center justify-center text-white shadow-sm shadow-orange-500/25 transition-transform group-hover:scale-105">
                  <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
                    <path d="M12 2C7.8 2 4.5 5.2 4.5 9.3c0 4.8 5.6 10.6 7.1 12.1.2.2.6.2.8 0 1.5-1.5 7.1-7.3 7.1-12.1C19.5 5.2 16.2 2 12 2zm0 10.2a2.9 2.9 0 1 1 0-5.8 2.9 2.9 0 0 1 0 5.8z" />
                  </svg>
                </div>
                <div className="flex flex-col">
                  <span
                    className={`font-bold text-sm sm:text-base tracking-tight leading-tight transition-colors ${isHeroGlass ? 'text-[#272019]' : 'text-charcoal-900 dark:text-white'
                      }`}
                  >
                    Campus Circles
                  </span>
                </div>
              </Link>
            </div>

            {/* Desktop Navigation */}
            {isAuthenticated && (
              <nav className="hidden lg:flex items-center gap-1" aria-label="Main navigation">
                {navLinks.map((link) => {
                  const isActive = activeTab === link.id;
                  const Icon = link.icon;
                  return (
                    <Link
                      key={link.id}
                      href={link.href}
                      onClick={(e) => handleNavLinkClick(e, link.id, link.href)}
                      className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-sm font-medium transition-all ${isActive
                        ? 'bg-swiggy-orange text-white shadow-sm'
                        : isHeroGlass
                          ? 'text-[#272019]/80 hover:text-[#272019] hover:bg-white/30'
                          : 'text-charcoal-600 dark:text-slate-300 hover:text-swiggy-orange dark:hover:text-swiggy-orange hover:bg-white/50 dark:hover:bg-white/10'
                        }`}
                      aria-current={isActive ? 'page' : undefined}
                    >
                      <Icon className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                      <span>{link.label}</span>
                    </Link>
                  );
                })}
              </nav>
            )}

            {/* Right Action Tools */}
            <div className="hidden md:flex items-center gap-1.5">
              {/* Theme Toggle */}
              <button
                onClick={toggleTheme}
                className={`p-2 rounded-full transition-colors ${isHeroGlass
                  ? 'text-[#272019]/80 hover:text-[#272019] hover:bg-white/30'
                  : 'text-charcoal-500 dark:text-slate-400 hover:text-swiggy-orange dark:hover:text-swiggy-orange hover:bg-white/50 dark:hover:bg-white/10'
                  }`}
                title={`Switch to ${theme === 'light' ? 'Dark' : 'Light'} Mode`}
                aria-label={`Switch to ${theme === 'light' ? 'Dark' : 'Light'} Mode`}
              >
                {theme === 'light' ? (
                  <Moon className="w-5 h-5" />
                ) : (
                  <Sun className="w-5 h-5" />
                )}
              </button>

              {isAuthenticated && currentUser ? (
                <>
                  {/* Active Group Cart */}
                  {activeCircle && (
                    <Link href={`/circles/${activeCircle.id}`} aria-label={`Active group cart for ${activeCircle.name}, ${activeCartCount} items`}>
                      <button
                        className={`relative p-2 rounded-full transition-colors ${isHeroGlass
                          ? 'text-[#272019]/80 hover:text-[#272019] hover:bg-white/30'
                          : 'text-charcoal-500 dark:text-slate-400 hover:text-swiggy-orange hover:bg-white/50 dark:hover:bg-white/10'
                          }`}
                      >
                        <ShoppingBag className="w-5 h-5" />
                        {activeCartCount > 0 && (
                          <span className="absolute -top-0.5 -right-0.5 bg-swiggy-orange text-white text-[9px] font-black w-4 h-4 rounded-full flex items-center justify-center">
                            {activeCartCount}
                          </span>
                        )}
                      </button>
                    </Link>
                  )}

                  {/* User Profile Dropdown */}
                  <div className="relative">
                    <button
                      onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                      className={`flex items-center gap-2 group p-1 rounded-full transition-colors ${isHeroGlass
                        ? 'hover:bg-white/30'
                        : 'hover:bg-white/50 dark:hover:bg-white/10'
                        }`}
                      aria-expanded={userDropdownOpen}
                      aria-haspopup="true"
                      aria-label="User menu"
                    >
                      <div className="w-8 h-8 rounded-full overflow-hidden border border-slate-100 dark:border-slate-800 transition-colors group-hover:border-swiggy-orange">
                        <Image
                          src={currentUser.avatar_url || ''}
                          alt={currentUser.full_name}
                          width={32}
                          height={32}
                          className="object-cover"
                          unoptimized
                        />
                      </div>
                    </button>

                    {userDropdownOpen && (
                      <div
                        className="absolute right-0 mt-2 w-56 rounded-2xl bg-white/80 dark:bg-[#12141c]/90 backdrop-blur-3xl backdrop-saturate-150 shadow-2xl border border-white/40 dark:border-white/10 p-2 z-50"
                        style={{
                          backdropFilter: 'blur(28px) saturate(180%)',
                          WebkitBackdropFilter: 'blur(28px) saturate(180%)',
                        }}
                      >
                        <div className="px-3 py-2 border-b border-slate-50 dark:border-slate-800">
                          <p className="font-bold text-sm text-charcoal-900 dark:text-white truncate">{currentUser.full_name}</p>
                          <p className="text-xs text-charcoal-400 dark:text-slate-500 truncate">{currentUser.college}</p>
                        </div>
                        <div className="py-1 space-y-1">
                          <Link
                            href="/dashboard"
                            onClick={() => setUserDropdownOpen(false)}
                            className="w-full text-left flex items-center gap-2 px-3 py-2 text-sm font-medium text-charcoal-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition"
                          >
                            <User className="w-4 h-4 text-swiggy-orange" />
                            <span>Profile</span>
                          </Link>
                          <Link
                            href="/circles/create"
                            onClick={() => setUserDropdownOpen(false)}
                            className="w-full text-left flex items-center gap-2 px-3 py-2 text-sm font-medium text-charcoal-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition"
                          >
                            <Plus className="w-4 h-4 text-swiggy-orange" />
                            <span>Create Circle</span>
                          </Link>
                          <div className="h-px bg-slate-50 dark:border-slate-800 my-1" />
                          <button
                            onClick={() => {
                              setUserDropdownOpen(false);
                              logout();
                            }}
                            className="w-full text-left flex items-center gap-2 px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition"
                          >
                            <LogOut className="w-4 h-4" />
                            <span>Sign Out</span>
                          </button>
                          {isAdmin && (
                            <>
                              <div className="h-px bg-slate-50 dark:border-slate-800 my-1" />
                              <p className="px-3 py-1 text-xs font-bold uppercase tracking-wider text-charcoal-400 dark:text-slate-500">Organizer Tools</p>
                              <Link
                                href="/dashboard"
                                onClick={() => setUserDropdownOpen(false)}
                                className="w-full text-left flex items-center gap-2 px-3 py-2 text-sm font-medium text-charcoal-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition"
                              >
                                <Lock className="w-4 h-4 text-swiggy-orange" />
                                <span>Admin Analytics</span>
                              </Link>
                            </>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <Link href="/auth">
                  <Button
                    size="sm"
                    className="rounded-full px-4 text-sm font-bold bg-swiggy-orange hover:bg-swiggy-dark text-white border-none h-9"
                  >
                    Login
                  </Button>
                </Link>
              )}
            </div>

            {/* Mobile Actions */}
            <div className="flex md:hidden items-center gap-1.5">
              {isAuthenticated && activeCircle && (
                <Link href={`/circles/${activeCircle.id}`} aria-label={`Active group cart for ${activeCircle.name}, ${activeCartCount} items`}>
                  <button
                    className={`relative p-2 rounded-full transition-colors ${isHeroGlass
                      ? 'text-[#272019]/80 hover:text-[#272019] hover:bg-white/30'
                      : 'text-charcoal-500 dark:text-slate-400 hover:text-swiggy-orange'
                      }`}
                  >
                    <ShoppingBag className="w-5 h-5" />
                    {activeCartCount > 0 && (
                      <span className="absolute -top-0.5 -right-0.5 bg-swiggy-orange text-white text-[8px] font-black w-4 h-4 rounded-full flex items-center justify-center">
                        {activeCartCount}
                      </span>
                    )}
                  </button>
                </Link>
              )}

              <button
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className={`p-2 rounded-full transition-colors ${isHeroGlass
                  ? 'text-[#272019]/80 hover:text-[#272019] hover:bg-white/30'
                  : 'text-charcoal-500 dark:text-slate-400 hover:text-swiggy-orange hover:bg-white/50 dark:hover:bg-white/10'
                  }`}
                aria-expanded={mobileMenuOpen}
                aria-controls="mobile-menu"
                aria-label="Open menu"
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div
            id="mobile-menu"
            className="pointer-events-auto md:hidden max-w-6xl mx-auto mt-2 rounded-3xl border border-white/40 dark:border-white/10 bg-white/80 dark:bg-[#12141c]/90 backdrop-blur-3xl backdrop-saturate-150 px-4 pt-3 pb-5 space-y-3 shadow-2xl"
            style={{
              backdropFilter: 'blur(28px) saturate(180%)',
              WebkitBackdropFilter: 'blur(28px) saturate(180%)',
            }}
            role="navigation"
            aria-label="Mobile menu"
          >
            {isAuthenticated && currentUser ? (
              <div className="flex items-center justify-between p-3 bg-charcoal-50 dark:bg-slate-800 rounded-2xl">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full overflow-hidden relative border border-orange-300 dark:border-slate-600">
                    <Image
                      src={currentUser.avatar_url || ''}
                      alt={currentUser.full_name}
                      width={40}
                      height={40}
                      className="object-cover"
                      unoptimized
                    />
                  </div>
                  <div>
                    <p className="font-bold text-sm text-charcoal-900 dark:text-white">{currentUser.full_name}</p>
                    <p className="text-xs text-charcoal-500 dark:text-slate-400">{currentUser.college}</p>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    logout();
                  }}
                  className="px-3 py-1.5 rounded-xl bg-red-100 dark:bg-red-950/40 text-red-600 dark:text-red-400 text-xs font-bold"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <div className="p-3 bg-charcoal-50 dark:bg-slate-800 rounded-2xl flex items-center justify-between">
                <div>
                  <p className="font-bold text-sm text-charcoal-900 dark:text-white">Guest Student</p>
                  <p className="text-xs text-charcoal-500 dark:text-slate-400">Sign in to join group orders</p>
                </div>
                <Link
                  href="/auth"
                  onClick={() => setMobileMenuOpen(false)}
                  className="px-3.5 py-1.5 rounded-xl bg-swiggy-orange text-white text-xs font-bold shadow-sm"
                >
                  Login / Register
                </Link>
              </div>
            )}

            <div className="space-y-1 pt-2">
              {isAuthenticated && (
                <>
                  {navLinks.map((link) => {
                    const Icon = link.icon;
                    const isActive = activeTab === link.id;
                    return (
                      <Link
                        key={link.id}
                        href={link.href}
                        onClick={(e) => handleNavLinkClick(e, link.id, link.href)}
                        className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${isActive
                          ? 'bg-swiggy-orange text-white'
                          : 'text-charcoal-700 dark:text-slate-200 hover:bg-charcoal-50 dark:hover:bg-slate-800'
                          }`}
                        aria-current={isActive ? 'page' : undefined}
                      >
                        <Icon className="w-5 h-5" aria-hidden="true" />
                        <span>{link.label}</span>
                      </Link>
                    );
                  })}
                  <Link
                    href="/circles/create"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-3 px-3 py-2.5 text-sm font-bold text-swiggy-orange hover:bg-orange-50 dark:hover:bg-orange-500/10 rounded-xl"
                  >
                    <Plus className="w-5 h-5" />
                    <span>Create New Circle</span>
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>
    </>
  );
}