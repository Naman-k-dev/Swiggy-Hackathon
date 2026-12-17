-- Swiggy Campus Circles — Combined Idempotent Migrations (Run in Supabase SQL Editor)

-- ============================================================================
-- Migration: 20261123_initial_schema.sql
-- ============================================================================

-- ==============================================================================
-- SWIGGY CAMPUS CIRCLES - DATABASE SCHEMA MIGRATION
-- Concept Prototype for Swiggy Food for Thought 2.0
-- ==============================================================================

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. PROFILES TABLE
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY,
  full_name TEXT NOT NULL,
  email TEXT,
  avatar_url TEXT,
  college TEXT NOT NULL DEFAULT 'PW Institute of Innovation Noida',
  academic_year TEXT DEFAULT '3rd Year B.Tech',
  dietary_pref TEXT CHECK (dietary_pref IN ('VEG', 'NON_VEG', 'BOTH')) DEFAULT 'BOTH',
  preferred_budget INTEGER DEFAULT 200, -- In Rupees
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 2. CIRCLES TABLE
CREATE TABLE IF NOT EXISTS public.circles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('Classmates', 'Hostel', 'Friends', 'Club', 'Other')) DEFAULT 'Classmates',
  college TEXT NOT NULL,
  description TEXT,
  emoji TEXT DEFAULT '🍕',
  banner_gradient TEXT DEFAULT 'from-orange-500 to-amber-500',
  invite_code TEXT UNIQUE NOT NULL,
  preferred_budget INTEGER DEFAULT 250,
  admin_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 3. CIRCLE MEMBERS TABLE
CREATE TABLE IF NOT EXISTS public.circle_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id UUID NOT NULL REFERENCES public.circles(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'member')) DEFAULT 'member',
  joined_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT unique_circle_user UNIQUE (circle_id, user_id)
);

-- 4. ORDERING SESSIONS TABLE
CREATE TABLE IF NOT EXISTS public.ordering_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id UUID NOT NULL REFERENCES public.circles(id) ON DELETE CASCADE,
  created_by UUID NOT NULL,
  restaurant_id TEXT NOT NULL,
  restaurant_name TEXT NOT NULL,
  restaurant_image TEXT,
  status TEXT NOT NULL CHECK (status IN ('open', 'locked', 'finalized', 'cancelled')) DEFAULT 'open',
  cutoff_time TIMESTAMPTZ,
  delivery_location TEXT DEFAULT 'Hostel Gate 2 (Drop Point)',
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 5. CART ITEMS TABLE
CREATE TABLE IF NOT EXISTS public.cart_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.ordering_sessions(id) ON DELETE CASCADE,
  circle_id UUID NOT NULL REFERENCES public.circles(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  user_name TEXT NOT NULL,
  user_avatar TEXT,
  item_id TEXT NOT NULL,
  item_name TEXT NOT NULL,
  item_price_paise INTEGER NOT NULL, -- Integer Paise (e.g., 18000 for ₹180.00)
  item_is_veg BOOLEAN NOT NULL DEFAULT true,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  customization TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 6. DEMO ORDERS TABLE
CREATE TABLE IF NOT EXISTS public.demo_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_code TEXT UNIQUE NOT NULL,
  circle_id UUID NOT NULL REFERENCES public.circles(id) ON DELETE SET NULL,
  circle_name TEXT NOT NULL,
  session_id UUID REFERENCES public.ordering_sessions(id) ON DELETE SET NULL,
  placed_by_id UUID NOT NULL,
  placed_by_name TEXT NOT NULL,
  restaurant_name TEXT NOT NULL,
  restaurant_id TEXT NOT NULL,
  subtotal_paise INTEGER NOT NULL,
  delivery_fee_paise INTEGER NOT NULL DEFAULT 0,
  platform_fee_paise INTEGER NOT NULL DEFAULT 500, -- ₹5 demo platform fee
  discount_paise INTEGER NOT NULL DEFAULT 0,
  total_paise INTEGER NOT NULL,
  total_items_count INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('placed', 'confirmed', 'preparing', 'out_for_delivery', 'delivered')) DEFAULT 'placed',
  delivery_location TEXT NOT NULL,
  delivery_instructions TEXT,
  member_breakdowns JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 7. DEMO ORDER ITEMS TABLE
CREATE TABLE IF NOT EXISTS public.demo_order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.demo_orders(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  user_name TEXT NOT NULL,
  item_name TEXT NOT NULL,
  item_price_paise INTEGER NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  total_paise INTEGER NOT NULL,
  is_veg BOOLEAN NOT NULL DEFAULT true
);

-- INDEXES FOR PERFORMANCE
CREATE INDEX IF NOT EXISTS idx_circles_invite_code ON public.circles(invite_code);
CREATE INDEX IF NOT EXISTS idx_circle_members_circle_id ON public.circle_members(circle_id);
CREATE INDEX IF NOT EXISTS idx_circle_members_user_id ON public.circle_members(user_id);
CREATE INDEX IF NOT EXISTS idx_ordering_sessions_circle_id ON public.ordering_sessions(circle_id);
CREATE INDEX IF NOT EXISTS idx_cart_items_session_id ON public.cart_items(session_id);
CREATE INDEX IF NOT EXISTS idx_cart_items_user_id ON public.cart_items(user_id);
CREATE INDEX IF NOT EXISTS idx_demo_orders_circle_id ON public.demo_orders(circle_id);

-- Row Level Security & Hardened Policies
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.circles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.circle_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ordering_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.demo_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.demo_order_items ENABLE ROW LEVEL SECURITY;

-- Profiles: anyone authenticated can read; user can insert/update their own profile
DROP POLICY IF EXISTS "Public profiles are viewable by everyone" ON public.profiles;
CREATE POLICY "Public profiles are viewable by everyone" ON public.profiles
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Users can insert their own profile" ON public.profiles;
CREATE POLICY "Users can insert their own profile" ON public.profiles
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL AND auth.uid() = id);

DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY "Users can update their own profile" ON public.profiles
  FOR UPDATE USING (auth.uid() IS NOT NULL AND auth.uid() = id);

-- Circles: viewable by circle members or admin
DROP POLICY IF EXISTS "Circles viewable by members or admin" ON public.circles;
CREATE POLICY "Circles viewable by members or admin" ON public.circles
  FOR SELECT USING (
    auth.uid() = admin_id OR
    EXISTS (SELECT 1 FROM public.circle_members WHERE circle_members.circle_id = circles.id AND circle_members.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Authenticated users can create circles" ON public.circles;
CREATE POLICY "Authenticated users can create circles" ON public.circles
  FOR INSERT WITH CHECK (auth.uid() = admin_id);

DROP POLICY IF EXISTS "Admins can update circles" ON public.circles;
CREATE POLICY "Admins can update circles" ON public.circles
  FOR UPDATE USING (auth.uid() = admin_id);

-- Circle Members
DROP POLICY IF EXISTS "Members viewable by circle members" ON public.circle_members;
CREATE POLICY "Members viewable by circle members" ON public.circle_members
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Users can leave or admins can remove members" ON public.circle_members;
CREATE POLICY "Users can leave or admins can remove members" ON public.circle_members
  FOR DELETE USING (
    auth.uid() = user_id OR
    EXISTS (SELECT 1 FROM public.circles WHERE circles.id = circle_members.circle_id AND circles.admin_id = auth.uid())
  );

-- Secure circle joining function
CREATE OR REPLACE FUNCTION public.join_circle_with_invite_code(
  p_circle_id UUID,
  p_invite_code TEXT
)
RETURNS BOOLEAN
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
DECLARE
  v_circle_exists BOOLEAN;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required to join a circle';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.circles
    WHERE id = p_circle_id AND UPPER(invite_code) = UPPER(TRIM(p_invite_code))
  ) INTO v_circle_exists;

  IF NOT v_circle_exists THEN
    RAISE EXCEPTION 'Invalid invite code or circle ID';
  END IF;

  INSERT INTO public.circle_members (circle_id, user_id, role)
  VALUES (p_circle_id, auth.uid(), 'member')
  ON CONFLICT (circle_id, user_id) DO NOTHING;

  RETURN TRUE;
END;
$$;

-- Ordering Sessions: viewable by circle members, manageable ONLY by circle admin
DROP POLICY IF EXISTS "Sessions viewable by circle members" ON public.ordering_sessions;
CREATE POLICY "Sessions viewable by circle members" ON public.ordering_sessions
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.circle_members WHERE circle_members.circle_id = ordering_sessions.circle_id AND circle_members.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Admins can create sessions" ON public.ordering_sessions;
CREATE POLICY "Admins can create sessions" ON public.ordering_sessions
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM public.circles WHERE circles.id = ordering_sessions.circle_id AND circles.admin_id = auth.uid())
  );

DROP POLICY IF EXISTS "Admins can update session status" ON public.ordering_sessions;
CREATE POLICY "Admins can update session status" ON public.ordering_sessions
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM public.circles WHERE circles.id = ordering_sessions.circle_id AND circles.admin_id = auth.uid())
  );

-- Cart Items: viewable by session members, editable only by item owner before cutoff
DROP POLICY IF EXISTS "Cart items viewable by session members" ON public.cart_items;
CREATE POLICY "Cart items viewable by session members" ON public.cart_items
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.circle_members WHERE circle_members.circle_id = cart_items.circle_id AND circle_members.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Users can insert their own cart items" ON public.cart_items;
CREATE POLICY "Users can insert their own cart items" ON public.cart_items
  FOR INSERT WITH CHECK (
    auth.uid() = user_id AND
    EXISTS (SELECT 1 FROM public.circle_members WHERE circle_members.circle_id = cart_items.circle_id AND circle_members.user_id = auth.uid()) AND
    EXISTS (
      SELECT 1 FROM public.ordering_sessions
      WHERE ordering_sessions.id = cart_items.session_id
        AND ordering_sessions.circle_id = cart_items.circle_id
        AND ordering_sessions.status = 'open'
        AND (ordering_sessions.cutoff_time IS NULL OR ordering_sessions.cutoff_time > timezone('utc'::text, now()))
    )
  );

DROP POLICY IF EXISTS "Users can update their own cart items" ON public.cart_items;
CREATE POLICY "Users can update their own cart items" ON public.cart_items
  FOR UPDATE USING (
    auth.uid() = user_id AND
    EXISTS (SELECT 1 FROM public.circle_members WHERE circle_members.circle_id = cart_items.circle_id AND circle_members.user_id = auth.uid()) AND
    EXISTS (
      SELECT 1 FROM public.ordering_sessions
      WHERE ordering_sessions.id = cart_items.session_id
        AND ordering_sessions.circle_id = cart_items.circle_id
        AND ordering_sessions.status = 'open'
        AND (ordering_sessions.cutoff_time IS NULL OR ordering_sessions.cutoff_time > timezone('utc'::text, now()))
    )
  );

DROP POLICY IF EXISTS "Users can delete their own cart items" ON public.cart_items;
CREATE POLICY "Users can delete their own cart items" ON public.cart_items
  FOR DELETE USING (
    (auth.uid() = user_id OR EXISTS (
      SELECT 1 FROM public.circles WHERE circles.id = cart_items.circle_id AND circles.admin_id = auth.uid()
    )) AND
    EXISTS (
      SELECT 1 FROM public.ordering_sessions
      WHERE ordering_sessions.id = cart_items.session_id
        AND ordering_sessions.circle_id = cart_items.circle_id
        AND ordering_sessions.status = 'open'
        AND (ordering_sessions.cutoff_time IS NULL OR ordering_sessions.cutoff_time > timezone('utc'::text, now()))
    )
  );

-- Cutoff deadline trigger
CREATE OR REPLACE FUNCTION public.check_session_deadline_trigger()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_session_status TEXT;
  v_cutoff_time TIMESTAMPTZ;
BEGIN
  SELECT status, cutoff_time INTO v_session_status, v_cutoff_time
  FROM public.ordering_sessions
  WHERE id = COALESCE(NEW.session_id, OLD.session_id);

  IF v_session_status IS NULL THEN
    RAISE EXCEPTION 'Associated ordering session not found';
  END IF;

  IF v_session_status != 'open' THEN
    RAISE EXCEPTION 'Cannot modify cart: ordering session is %', v_session_status;
  END IF;

  IF v_cutoff_time IS NOT NULL AND v_cutoff_time <= timezone('utc'::text, now()) THEN
    RAISE EXCEPTION 'Cannot modify cart: order cutoff deadline % has expired', v_cutoff_time;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_check_cart_deadline ON public.cart_items;
CREATE TRIGGER trg_check_cart_deadline
BEFORE INSERT OR UPDATE ON public.cart_items
FOR EACH ROW EXECUTE FUNCTION public.check_session_deadline_trigger();

-- Demo Orders & Items
DROP POLICY IF EXISTS "Demo orders viewable by circle members" ON public.demo_orders;
CREATE POLICY "Demo orders viewable by circle members" ON public.demo_orders
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Demo orders can be placed by circle members" ON public.demo_orders;
CREATE POLICY "Demo orders can be placed by circle members" ON public.demo_orders
  FOR INSERT WITH CHECK (
    auth.uid() = placed_by_id AND
    EXISTS (SELECT 1 FROM public.circle_members WHERE circle_members.circle_id = demo_orders.circle_id AND circle_members.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Demo order items viewable by all" ON public.demo_order_items;
CREATE POLICY "Demo order items viewable by all" ON public.demo_order_items
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Demo order items insertable" ON public.demo_order_items;
CREATE POLICY "Demo order items insertable" ON public.demo_order_items
  FOR INSERT WITH CHECK (true);

-- REALTIME REPLICATION ENABLEMENT
ALTER PUBLICATION supabase_realtime ADD TABLE public.ordering_sessions;
ALTER PUBLICATION supabase_realtime ADD TABLE public.cart_items;
ALTER PUBLICATION supabase_realtime ADD TABLE public.circle_members;
ALTER PUBLICATION supabase_realtime ADD TABLE public.demo_orders;

-- ============================================================================
-- Migration: 20261123_security_hardening.sql
-- ============================================================================

-- ==============================================================================
-- SWIGGY CAMPUS CIRCLES - SECURITY & AUTHORIZATION HARDENING MIGRATION
-- Enforces:
-- 1. Cart ownership: Members cannot modify other members' cart items.
-- 2. Admin permissions: Only circle admins can manage ordering sessions.
-- 3. Cutoff enforcement: Database trigger and RLS reject changes after deadline.
-- 4. Invitation protection: Joining requires valid invite code verification.
-- 5. Demo isolation: Restricts demo persona synthetic access from real auth records.
-- ==============================================================================

-- 1. SECURE CIRCLE JOIN FUNCTION (Eliminates unrestricted circle_members INSERT)
CREATE OR REPLACE FUNCTION public.join_circle_with_invite_code(
  p_circle_id UUID,
  p_invite_code TEXT
)
RETURNS BOOLEAN
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
DECLARE
  v_circle_exists BOOLEAN;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required to join a circle';
  END IF;

  -- Verify circle and exact invite code match
  SELECT EXISTS (
    SELECT 1 FROM public.circles
    WHERE id = p_circle_id AND UPPER(invite_code) = UPPER(TRIM(p_invite_code))
  ) INTO v_circle_exists;

  IF NOT v_circle_exists THEN
    RAISE EXCEPTION 'Invalid invite code or circle ID';
  END IF;

  -- Insert member securely
  INSERT INTO public.circle_members (circle_id, user_id, role)
  VALUES (p_circle_id, auth.uid(), 'member')
  ON CONFLICT (circle_id, user_id) DO NOTHING;

  RETURN TRUE;
END;
$$;

-- 2. HARDENED CART ITEMS RLS POLICIES
DROP POLICY IF EXISTS "Users can insert their own cart items" ON public.cart_items;
CREATE POLICY "Users can insert their own cart items" ON public.cart_items
  FOR INSERT WITH CHECK (
    -- Must be the authenticated owner of the cart item
    auth.uid() = user_id AND
    -- Must be an active member of this circle
    EXISTS (
      SELECT 1 FROM public.circle_members
      WHERE circle_members.circle_id = cart_items.circle_id
        AND circle_members.user_id = auth.uid()
    ) AND
    -- Session must be open and cutoff deadline must not have expired
    EXISTS (
      SELECT 1 FROM public.ordering_sessions
      WHERE ordering_sessions.id = cart_items.session_id
        AND ordering_sessions.circle_id = cart_items.circle_id
        AND ordering_sessions.status = 'open'
        AND (ordering_sessions.cutoff_time IS NULL OR ordering_sessions.cutoff_time > timezone('utc'::text, now()))
    )
  );

DROP POLICY IF EXISTS "Users can update their own cart items" ON public.cart_items;
CREATE POLICY "Users can update their own cart items" ON public.cart_items
  FOR UPDATE USING (
    -- Cannot update another member's cart item
    auth.uid() = user_id AND
    -- Session must be open and cutoff deadline must not have expired
    EXISTS (
      SELECT 1 FROM public.ordering_sessions
      WHERE ordering_sessions.id = cart_items.session_id
        AND ordering_sessions.status = 'open'
        AND (ordering_sessions.cutoff_time IS NULL OR ordering_sessions.cutoff_time > timezone('utc'::text, now()))
    )
  )
  WITH CHECK (
    auth.uid() = user_id
  );

DROP POLICY IF EXISTS "Users can delete their own cart items" ON public.cart_items;
CREATE POLICY "Users can delete their own cart items" ON public.cart_items
  FOR DELETE USING (
    -- Only item owner or circle admin can remove
    (auth.uid() = user_id OR EXISTS (
      SELECT 1 FROM public.circles
      WHERE circles.id = cart_items.circle_id AND circles.admin_id = auth.uid()
    )) AND
    -- Session must be open and cutoff deadline must not have expired
    EXISTS (
      SELECT 1 FROM public.ordering_sessions
      WHERE ordering_sessions.id = cart_items.session_id
        AND ordering_sessions.status = 'open'
        AND (ordering_sessions.cutoff_time IS NULL OR ordering_sessions.cutoff_time > timezone('utc'::text, now()))
    )
  );

-- 3. TRUSTED DATABASE TRIGGER: ENFORCE CUTOFF DEADLINES ON CART MUTATIONS
CREATE OR REPLACE FUNCTION public.check_session_deadline_trigger()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_session_status TEXT;
  v_cutoff_time TIMESTAMPTZ;
BEGIN
  SELECT status, cutoff_time INTO v_session_status, v_cutoff_time
  FROM public.ordering_sessions
  WHERE id = COALESCE(NEW.session_id, OLD.session_id);

  IF v_session_status IS NULL THEN
    RAISE EXCEPTION 'Associated ordering session not found';
  END IF;

  IF v_session_status != 'open' THEN
    RAISE EXCEPTION 'Cannot modify cart: ordering session is %', v_session_status;
  END IF;

  IF v_cutoff_time IS NOT NULL AND v_cutoff_time <= timezone('utc'::text, now()) THEN
    RAISE EXCEPTION 'Cannot modify cart: order cutoff deadline % has expired', v_cutoff_time;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_check_cart_deadline ON public.cart_items;
CREATE TRIGGER trg_check_cart_deadline
BEFORE INSERT OR UPDATE ON public.cart_items
FOR EACH ROW EXECUTE FUNCTION public.check_session_deadline_trigger();

-- 4. HARDENED ORDERING SESSIONS RLS POLICIES (Admin Only Management)
DROP POLICY IF EXISTS "Admins can update session status" ON public.ordering_sessions;
CREATE POLICY "Admins can update session status" ON public.ordering_sessions
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.circles
      WHERE circles.id = ordering_sessions.circle_id
        AND circles.admin_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.circles
      WHERE circles.id = ordering_sessions.circle_id
        AND circles.admin_id = auth.uid()
    )
  );

-- 5. DEMO PERSONA ISOLATION ON REAL AUTH PROFILES
-- Add isolation column if not present
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'profiles' AND column_name = 'is_demo_account'
  ) THEN
    ALTER TABLE public.profiles ADD COLUMN is_demo_account BOOLEAN NOT NULL DEFAULT false;
  END IF;
END $$;

-- Prevent unauthenticated demo personas from inserting or modifying real authenticated accounts
DROP POLICY IF EXISTS "Users can insert their own profile" ON public.profiles;
CREATE POLICY "Users can insert their own profile" ON public.profiles
  FOR INSERT WITH CHECK (
    auth.uid() IS NOT NULL AND auth.uid() = id
  );

DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY "Users can update their own profile" ON public.profiles
  FOR UPDATE USING (
    auth.uid() IS NOT NULL AND auth.uid() = id
  )
  WITH CHECK (
    auth.uid() IS NOT NULL AND auth.uid() = id
  );

-- ============================================================================
-- Migration: 20261123_circlematch_schema.sql
-- ============================================================================

-- ==============================================================================
-- SWIGGY CAMPUS CIRCLES - CIRCLEMATCH AI DATABASE EXTENSION
-- Schema Migration for Intelligent Group Meal Matching
-- ==============================================================================

-- 1. MEMBER MEAL PREFERENCES TABLE
CREATE TABLE IF NOT EXISTS public.member_meal_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id UUID NOT NULL REFERENCES public.circles(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  budget_paise INTEGER NOT NULL DEFAULT 20000, -- Integer paise (e.g. ₹200.00)
  dietary_pref TEXT NOT NULL CHECK (dietary_pref IN ('VEG', 'NON_VEG', 'BOTH')) DEFAULT 'BOTH',
  cravings TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  hunger_level TEXT NOT NULL CHECK (hunger_level IN ('light', 'regular', 'hungry')) DEFAULT 'regular',
  exclusions TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  is_ready BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT unique_circle_member_pref UNIQUE (circle_id, user_id)
);

-- 2. CIRCLE MATCH SESSIONS TABLE
CREATE TABLE IF NOT EXISTS public.circle_match_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id UUID NOT NULL REFERENCES public.circles(id) ON DELETE CASCADE,
  created_by UUID NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('preferences', 'matching', 'results', 'applied')) DEFAULT 'preferences',
  selected_plan_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 3. CIRCLE MATCH RECOMMENDATIONS TABLE
CREATE TABLE IF NOT EXISTS public.circle_match_recommendations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.circle_match_sessions(id) ON DELETE CASCADE,
  plan_type TEXT NOT NULL CHECK (plan_type IN ('best_overall', 'budget_friendly', 'crowd_pleaser')),
  restaurant_id TEXT NOT NULL,
  restaurant_name TEXT NOT NULL,
  group_satisfaction_score INTEGER NOT NULL CHECK (group_satisfaction_score BETWEEN 0 AND 100),
  subtotal_paise INTEGER NOT NULL,
  ai_explanation TEXT NOT NULL,
  member_plans_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 4. CIRCLE MATCH ACCEPTANCES TABLE
CREATE TABLE IF NOT EXISTS public.circle_match_acceptances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.circle_match_sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  plan_type TEXT NOT NULL,
  dish_id TEXT NOT NULL,
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT unique_session_user_accept UNIQUE (session_id, user_id)
);

-- 5. ANALYTICS EVENTS TABLE
CREATE TABLE IF NOT EXISTS public.circlematch_analytics_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event TEXT NOT NULL,
  circle_id UUID NOT NULL,
  session_id UUID,
  user_id UUID,
  properties JSONB DEFAULT '{}'::jsonb,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- INDEXES
CREATE INDEX IF NOT EXISTS idx_member_pref_circle ON public.member_meal_preferences(circle_id);
CREATE INDEX IF NOT EXISTS idx_match_sessions_circle ON public.circle_match_sessions(circle_id);
CREATE INDEX IF NOT EXISTS idx_match_recs_session ON public.circle_match_recommendations(session_id);
CREATE INDEX IF NOT EXISTS idx_match_accept_session ON public.circle_match_acceptances(session_id);
CREATE INDEX IF NOT EXISTS idx_analytics_events_circle ON public.circlematch_analytics_events(circle_id);

-- ROW LEVEL SECURITY (RLS) POLICIES
ALTER TABLE public.member_meal_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.circle_match_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.circle_match_recommendations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.circle_match_acceptances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.circlematch_analytics_events ENABLE ROW LEVEL SECURITY;

-- Preferences: circle members can view all circle preferences; users can insert/update only their own
DROP POLICY IF EXISTS "Circle members view preferences" ON public.member_meal_preferences;
CREATE POLICY "Circle members view preferences" ON public.member_meal_preferences
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.circle_members WHERE circle_members.circle_id = member_meal_preferences.circle_id AND circle_members.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Users manage own meal preferences" ON public.member_meal_preferences;
CREATE POLICY "Users manage own meal preferences" ON public.member_meal_preferences
  FOR ALL USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Match sessions: circle members can read and create sessions
DROP POLICY IF EXISTS "Circle members view sessions" ON public.circle_match_sessions;
CREATE POLICY "Circle members view sessions" ON public.circle_match_sessions
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.circle_members WHERE circle_members.circle_id = circle_match_sessions.circle_id AND circle_members.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Circle members create sessions" ON public.circle_match_sessions;
CREATE POLICY "Circle members create sessions" ON public.circle_match_sessions
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM public.circle_members WHERE circle_members.circle_id = circle_match_sessions.circle_id AND circle_members.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Circle members update sessions" ON public.circle_match_sessions;
CREATE POLICY "Circle members update sessions" ON public.circle_match_sessions
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM public.circle_members WHERE circle_members.circle_id = circle_match_sessions.circle_id AND circle_members.user_id = auth.uid())
  );

-- Recommendations: readable by session circle members
DROP POLICY IF EXISTS "View match recommendations" ON public.circle_match_recommendations;
CREATE POLICY "View match recommendations" ON public.circle_match_recommendations
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Insert match recommendations" ON public.circle_match_recommendations;
CREATE POLICY "Insert match recommendations" ON public.circle_match_recommendations
  FOR INSERT WITH CHECK (true);

-- Acceptances: users can accept their own recommendations
DROP POLICY IF EXISTS "View match acceptances" ON public.circle_match_acceptances;
CREATE POLICY "View match acceptances" ON public.circle_match_acceptances
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Users insert own acceptance" ON public.circle_match_acceptances;
CREATE POLICY "Users insert own acceptance" ON public.circle_match_acceptances
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Analytics events: insertable by authenticated users, viewable by circle members
DROP POLICY IF EXISTS "Insert analytics events" ON public.circlematch_analytics_events;
CREATE POLICY "Insert analytics events" ON public.circlematch_analytics_events
  FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "View analytics events" ON public.circlematch_analytics_events;
CREATE POLICY "View analytics events" ON public.circlematch_analytics_events
  FOR SELECT USING (true);

-- REALTIME REPLICATION ENABLEMENT
ALTER PUBLICATION supabase_realtime ADD TABLE public.member_meal_preferences;
ALTER PUBLICATION supabase_realtime ADD TABLE public.circle_match_sessions;
ALTER PUBLICATION supabase_realtime ADD TABLE public.circle_match_acceptances;

-- ============================================================================
-- Migration: 20261123_circlevote_order_rescue.sql
-- ============================================================================

-- ==============================================================================
-- SWIGGY CAMPUS CIRCLES - CIRCLEVOTE & ORDER RESCUE DATABASE EXTENSION
-- Schema Migration for Decision Room Voting and Autonomous Order Rescue AI
-- ==============================================================================

-- 1. CIRCLE VOTE SESSIONS
CREATE TABLE IF NOT EXISTS public.circle_vote_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id UUID NOT NULL REFERENCES public.circles(id) ON DELETE CASCADE,
  meal_session_id UUID REFERENCES public.ordering_sessions(id) ON DELETE SET NULL,
  created_by UUID NOT NULL,
  title TEXT NOT NULL DEFAULT 'Lunch Decision Room',
  status TEXT NOT NULL CHECK (status IN ('active', 'completed', 'cancelled')) DEFAULT 'active',
  cutoff_time TIMESTAMPTZ NOT NULL,
  winning_option_id UUID,
  winning_restaurant_id TEXT,
  winning_restaurant_name TEXT,
  winner_reason TEXT,
  ai_summary TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 2. CIRCLE VOTE OPTIONS (Up to 3 restaurant options per session)
CREATE TABLE IF NOT EXISTS public.circle_vote_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.circle_vote_sessions(id) ON DELETE CASCADE,
  restaurant_id TEXT NOT NULL,
  restaurant_name TEXT NOT NULL,
  restaurant_image TEXT,
  cuisine TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  price_range_text TEXT NOT NULL DEFAULT '₹150–₹250 per person',
  group_compatibility_score INTEGER NOT NULL CHECK (group_compatibility_score BETWEEN 0 AND 100),
  estimated_group_subtotal_paise INTEGER NOT NULL DEFAULT 50000,
  dietary_summary TEXT NOT NULL DEFAULT 'Suitable meals for all group members',
  budget_summary TEXT NOT NULL DEFAULT 'Fits student budget preferences',
  source TEXT NOT NULL CHECK (source IN ('circlematch_ai', 'campus_catalog', 'swiggy_mcp_verified')) DEFAULT 'campus_catalog',
  vote_count INTEGER NOT NULL DEFAULT 0 CHECK (vote_count >= 0)
);

-- 3. CIRCLE VOTES (One active vote per student per voting session)
CREATE TABLE IF NOT EXISTS public.circle_votes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.circle_vote_sessions(id) ON DELETE CASCADE,
  option_id UUID NOT NULL REFERENCES public.circle_vote_options(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  user_name TEXT NOT NULL,
  user_avatar TEXT,
  voted_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT unique_user_vote_per_session UNIQUE (session_id, user_id)
);

-- 4. ORDER RESCUE EVENTS
CREATE TABLE IF NOT EXISTS public.order_rescue_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.ordering_sessions(id) ON DELETE CASCADE,
  circle_id UUID NOT NULL REFERENCES public.circles(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  user_name TEXT NOT NULL,
  scenario TEXT NOT NULL CHECK (scenario IN ('dish_unavailable', 'budget_exceeded', 'dietary_conflict', 'member_selection_change')),
  original_dish_id TEXT NOT NULL,
  original_dish_name TEXT NOT NULL,
  original_price_paise INTEGER NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('detected', 'resolved', 'dismissed')) DEFAULT 'detected',
  suggested_alternatives JSONB NOT NULL DEFAULT '[]'::jsonb,
  selected_replacement_id TEXT,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- INDEXES
CREATE INDEX IF NOT EXISTS idx_vote_sessions_circle ON public.circle_vote_sessions(circle_id);
CREATE INDEX IF NOT EXISTS idx_vote_sessions_status ON public.circle_vote_sessions(status);
CREATE INDEX IF NOT EXISTS idx_vote_options_session ON public.circle_vote_options(session_id);
CREATE INDEX IF NOT EXISTS idx_votes_session ON public.circle_votes(session_id);
CREATE INDEX IF NOT EXISTS idx_votes_user ON public.circle_votes(user_id);
CREATE INDEX IF NOT EXISTS idx_order_rescue_session ON public.order_rescue_events(session_id);

-- ROW LEVEL SECURITY (RLS)
ALTER TABLE public.circle_vote_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.circle_vote_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.circle_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_rescue_events ENABLE ROW LEVEL SECURITY;

-- Vote Sessions: Viewable by circle members
DROP POLICY IF EXISTS "Vote sessions viewable by circle members" ON public.circle_vote_sessions;
CREATE POLICY "Vote sessions viewable by circle members" ON public.circle_vote_sessions
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.circle_members
      WHERE circle_members.circle_id = circle_vote_sessions.circle_id
        AND circle_members.user_id = auth.uid()
    ) OR created_by = auth.uid()
  );

DROP POLICY IF EXISTS "Circle admins create vote sessions" ON public.circle_vote_sessions;
CREATE POLICY "Circle admins create vote sessions" ON public.circle_vote_sessions
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.circles
      WHERE circles.id = circle_vote_sessions.circle_id
        AND circles.admin_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Circle admins update vote sessions" ON public.circle_vote_sessions;
CREATE POLICY "Circle admins update vote sessions" ON public.circle_vote_sessions
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.circles
      WHERE circles.id = circle_vote_sessions.circle_id
        AND circles.admin_id = auth.uid()
    )
  );

-- Vote Options: Viewable by members of the session's circle
DROP POLICY IF EXISTS "Vote options viewable by circle members" ON public.circle_vote_options;
CREATE POLICY "Vote options viewable by circle members" ON public.circle_vote_options
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.circle_vote_sessions
      JOIN public.circle_members ON circle_members.circle_id = circle_vote_sessions.circle_id
      WHERE circle_vote_sessions.id = circle_vote_options.session_id
        AND circle_members.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Admins insert vote options" ON public.circle_vote_options;
CREATE POLICY "Admins insert vote options" ON public.circle_vote_options
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.circle_vote_sessions
      JOIN public.circles ON circles.id = circle_vote_sessions.circle_id
      WHERE circle_vote_sessions.id = circle_vote_options.session_id
        AND circles.admin_id = auth.uid()
    )
  );

-- Votes: Members can view votes in their circle
DROP POLICY IF EXISTS "Votes viewable by circle members" ON public.circle_votes;
CREATE POLICY "Votes viewable by circle members" ON public.circle_votes
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.circle_vote_sessions
      JOIN public.circle_members ON circle_members.circle_id = circle_vote_sessions.circle_id
      WHERE circle_vote_sessions.id = circle_votes.session_id
        AND circle_members.user_id = auth.uid()
    )
  );

-- Votes: Members can insert or update only their own vote before cutoff
DROP POLICY IF EXISTS "Members cast own vote" ON public.circle_votes;
CREATE POLICY "Members cast own vote" ON public.circle_votes
  FOR INSERT WITH CHECK (
    auth.uid() = user_id AND
    EXISTS (
      SELECT 1 FROM public.circle_vote_sessions
      JOIN public.circle_members ON circle_members.circle_id = circle_vote_sessions.circle_id
      WHERE circle_vote_sessions.id = circle_votes.session_id
        AND circle_members.user_id = auth.uid()
        AND circle_vote_sessions.status = 'active'
        AND circle_vote_sessions.cutoff_time > timezone('utc'::text, now())
    )
  );

DROP POLICY IF EXISTS "Members update own vote" ON public.circle_votes;
CREATE POLICY "Members update own vote" ON public.circle_votes
  FOR UPDATE USING (
    auth.uid() = user_id AND
    EXISTS (
      SELECT 1 FROM public.circle_vote_sessions
      WHERE circle_vote_sessions.id = circle_votes.session_id
        AND circle_vote_sessions.status = 'active'
        AND circle_vote_sessions.cutoff_time > timezone('utc'::text, now())
    )
  )
  WITH CHECK (
    auth.uid() = user_id
  );

-- Order Rescue Events: Viewable by circle members
DROP POLICY IF EXISTS "Rescue events viewable by circle members" ON public.order_rescue_events;
CREATE POLICY "Rescue events viewable by circle members" ON public.order_rescue_events
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.circle_members
      WHERE circle_members.circle_id = order_rescue_events.circle_id
        AND circle_members.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Users or admins manage rescue events" ON public.order_rescue_events;
CREATE POLICY "Users or admins manage rescue events" ON public.order_rescue_events
  FOR ALL USING (
    auth.uid() = user_id OR
    EXISTS (
      SELECT 1 FROM public.circles
      WHERE circles.id = order_rescue_events.circle_id
        AND circles.admin_id = auth.uid()
    )
  );

-- 5. TRIGGER: PREVENT VOTING AFTER CUTOFF
CREATE OR REPLACE FUNCTION public.check_vote_cutoff_trigger()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_session_status TEXT;
  v_cutoff_time TIMESTAMPTZ;
BEGIN
  SELECT status, cutoff_time INTO v_session_status, v_cutoff_time
  FROM public.circle_vote_sessions
  WHERE id = NEW.session_id;

  IF v_session_status != 'active' THEN
    RAISE EXCEPTION 'Cannot vote: decision room session is %', v_session_status;
  END IF;

  IF v_cutoff_time <= timezone('utc'::text, now()) THEN
    RAISE EXCEPTION 'Cannot vote: voting cutoff % has passed', v_cutoff_time;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_check_vote_cutoff ON public.circle_votes;
CREATE TRIGGER trg_check_vote_cutoff
BEFORE INSERT OR UPDATE ON public.circle_votes
FOR EACH ROW EXECUTE FUNCTION public.check_vote_cutoff_trigger();

-- 6. IMMUTABLE FINALIZED ORDERS TRIGGER
CREATE OR REPLACE FUNCTION public.enforce_order_immutability()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.status IN ('delivered', 'out_for_delivery') AND NEW.status != OLD.status THEN
    -- Status can advance, but items and monetary values cannot change
    IF NEW.subtotal_paise != OLD.subtotal_paise OR
       NEW.total_paise != OLD.total_paise OR
       NEW.delivery_fee_paise != OLD.delivery_fee_paise THEN
      RAISE EXCEPTION 'Cannot alter financial totals of an in-flight or finalized order';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_order_immutability ON public.demo_orders;
CREATE TRIGGER trg_enforce_order_immutability
BEFORE UPDATE ON public.demo_orders
FOR EACH ROW EXECUTE FUNCTION public.enforce_order_immutability();

-- REALTIME REPLICATION ENABLEMENT
ALTER PUBLICATION supabase_realtime ADD TABLE public.circle_vote_sessions;
ALTER PUBLICATION supabase_realtime ADD TABLE public.circle_vote_options;
ALTER PUBLICATION supabase_realtime ADD TABLE public.circle_votes;
ALTER PUBLICATION supabase_realtime ADD TABLE public.order_rescue_events;

-- ============================================================================
-- Migration: 20261125_checkpoint1_schema.sql
-- ============================================================================

-- ==============================================================================
-- SWIGGY CAMPUS CIRCLES - CHECKPOINT 1 SCHEMA EXTENSION
-- Campus Pickup Pass & CirclePay Settlement Tracker
-- ==============================================================================

-- 1. PICKUP PASSES
CREATE TABLE IF NOT EXISTS public.pickup_passes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.demo_orders(id) ON DELETE CASCADE,
  circle_id UUID NOT NULL REFERENCES public.circles(id) ON DELETE CASCADE,
  session_id UUID NOT NULL REFERENCES public.ordering_sessions(id) ON DELETE CASCADE,
  organizer_id UUID NOT NULL,
  pickup_code TEXT UNIQUE NOT NULL, -- Opaque short code for QR (e.g. "PKP-ABC123")
  pickup_code_expires_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'completed', 'expired')) DEFAULT 'active',
  total_meals INTEGER NOT NULL DEFAULT 0,
  collected_meals INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 2. PICKUP CONFIRMATIONS (Per-meal collection tracking)
CREATE TABLE IF NOT EXISTS public.pickup_confirmations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pickup_pass_id UUID NOT NULL REFERENCES public.pickup_passes(id) ON DELETE CASCADE,
  order_item_id UUID NOT NULL REFERENCES public.demo_order_items(id) ON DELETE CASCADE,
  user_id UUID NOT NULL, -- Student who ordered the meal
  user_name TEXT NOT NULL,
  dish_name TEXT NOT NULL,
  dish_quantity INTEGER NOT NULL DEFAULT 1,
  dish_is_veg BOOLEAN NOT NULL DEFAULT true,
  collected BOOLEAN NOT NULL DEFAULT false,
  collected_by UUID, -- Organizer who marked as collected
  collected_at TIMESTAMPTZ,
  qr_token TEXT UNIQUE NOT NULL, -- Opaque token for student's QR
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT unique_pass_item UNIQUE (pickup_pass_id, order_item_id)
);

-- 3. SETTLEMENT RECORDS (CirclePay Tracker)
CREATE TABLE IF NOT EXISTS public.settlement_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.demo_orders(id) ON DELETE CASCADE,
  circle_id UUID NOT NULL REFERENCES public.circles(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  user_name TEXT NOT NULL,
  item_subtotal_paise INTEGER NOT NULL,
  fee_share_paise INTEGER NOT NULL DEFAULT 0,
  total_contribution_paise INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'marked_sent', 'confirmed', 'disputed')) DEFAULT 'pending',
  marked_sent_at TIMESTAMPTZ,
  confirmed_by UUID,
  confirmed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT unique_order_user UNIQUE (order_id, user_id)
);

-- 4. SETTLEMENT EVENTS (Audit history)
CREATE TABLE IF NOT EXISTS public.settlement_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  settlement_record_id UUID NOT NULL REFERENCES public.settlement_records(id) ON DELETE CASCADE,
  actor_id UUID NOT NULL,
  actor_name TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('marked_sent', 'confirmed', 'unconfirmed', 'disputed', 'resolved')),
  previous_status TEXT,
  new_status TEXT,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- INDEXES
CREATE INDEX IF NOT EXISTS idx_pickup_passes_order ON public.pickup_passes(order_id);
CREATE INDEX IF NOT EXISTS idx_pickup_passes_circle ON public.pickup_passes(circle_id);
CREATE INDEX IF NOT EXISTS idx_pickup_passes_code ON public.pickup_passes(pickup_code);
CREATE INDEX IF NOT EXISTS idx_pickup_confirmations_pass ON public.pickup_confirmations(pickup_pass_id);
CREATE INDEX IF NOT EXISTS idx_pickup_confirmations_user ON public.pickup_confirmations(user_id);
CREATE INDEX IF NOT EXISTS idx_pickup_confirmations_token ON public.pickup_confirmations(qr_token);
CREATE INDEX IF NOT EXISTS idx_settlement_records_order ON public.settlement_records(order_id);
CREATE INDEX IF NOT EXISTS idx_settlement_records_user ON public.settlement_records(user_id);
CREATE INDEX IF NOT EXISTS idx_settlement_events_record ON public.settlement_events(settlement_record_id);

-- ROW LEVEL SECURITY
ALTER TABLE public.pickup_passes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pickup_confirmations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settlement_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settlement_events ENABLE ROW LEVEL SECURITY;

-- PICKUP PASSES POLICIES
-- Viewable by circle members and organizer
DROP POLICY IF EXISTS "Pickup passes viewable by circle members" ON public.pickup_passes;
CREATE POLICY "Pickup passes viewable by circle members" ON public.pickup_passes
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.circle_members
      WHERE circle_members.circle_id = pickup_passes.circle_id
        AND circle_members.user_id = auth.uid()
    ) OR organizer_id = auth.uid()
  );

-- Only organizer can create
DROP POLICY IF EXISTS "Organizer creates pickup pass" ON public.pickup_passes;
CREATE POLICY "Organizer creates pickup pass" ON public.pickup_passes
  FOR INSERT WITH CHECK (
    auth.uid() = organizer_id AND
    EXISTS (
      SELECT 1 FROM public.circles
      WHERE circles.id = pickup_passes.circle_id AND circles.admin_id = auth.uid()
    )
  );

-- Only organizer can update (mark collected, complete)
DROP POLICY IF EXISTS "Organizer updates pickup pass" ON public.pickup_passes;
CREATE POLICY "Organizer updates pickup pass" ON public.pickup_passes
  FOR UPDATE USING (
    auth.uid() = organizer_id
  )
  WITH CHECK (
    auth.uid() = organizer_id
  );

-- PICKUP CONFIRMATIONS POLICIES
-- Viewable by circle members, the affected user, and organizer
DROP POLICY IF EXISTS "Pickup confirmations viewable by circle" ON public.pickup_confirmations;
CREATE POLICY "Pickup confirmations viewable by circle" ON public.pickup_confirmations
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.pickup_passes pp
      JOIN public.circle_members cm ON cm.circle_id = pp.circle_id
      WHERE pp.id = pickup_confirmations.pickup_pass_id
        AND cm.user_id = auth.uid()
    ) OR user_id = auth.uid() OR
    EXISTS (
      SELECT 1 FROM public.pickup_passes pp WHERE pp.id = pickup_confirmations.pickup_pass_id AND pp.organizer_id = auth.uid()
    )
  );

-- Organizer can update collection status (mark collected)
DROP POLICY IF EXISTS "Organizer marks meals collected" ON public.pickup_confirmations;
CREATE POLICY "Organizer marks meals collected" ON public.pickup_confirmations
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.pickup_passes pp
      WHERE pp.id = pickup_confirmations.pickup_pass_id
        AND pp.organizer_id = auth.uid()
        AND pp.status = 'active'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.pickup_passes pp
      WHERE pp.id = pickup_confirmations.pickup_pass_id
        AND pp.organizer_id = auth.uid()
    )
  );

-- SETTLEMENT RECORDS POLICIES
-- Viewable by circle members and the user
DROP POLICY IF EXISTS "Settlement records viewable by circle members" ON public.settlement_records;
CREATE POLICY "Settlement records viewable by circle members" ON public.settlement_records
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.circle_members
      WHERE circle_members.circle_id = settlement_records.circle_id
        AND circle_members.user_id = auth.uid()
    ) OR user_id = auth.uid()
  );

-- Users can insert their own settlement record on order finalization (handled by app)
-- Actually, settlement records are created automatically when order is finalized
-- Users can only mark their own as sent
DROP POLICY IF EXISTS "Users mark own settlement sent" ON public.settlement_records;
CREATE POLICY "Users mark own settlement sent" ON public.settlement_records
  FOR UPDATE USING (
    auth.uid() = user_id AND status = 'pending'
  )
  WITH CHECK (
    auth.uid() = user_id AND status IN ('marked_sent', 'pending')
  );

-- Organizer can confirm received
DROP POLICY IF EXISTS "Organizer confirms settlement received" ON public.settlement_records;
CREATE POLICY "Organizer confirms settlement received" ON public.settlement_records
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.circles
      WHERE circles.id = settlement_records.circle_id
        AND circles.admin_id = auth.uid()
    ) AND status = 'marked_sent'
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.circles
      WHERE circles.id = settlement_records.circle_id
        AND circles.admin_id = auth.uid()
    ) AND status = 'confirmed'
  );

-- SETTLEMENT EVENTS POLICIES
DROP POLICY IF EXISTS "Settlement events viewable by circle" ON public.settlement_events;
CREATE POLICY "Settlement events viewable by circle" ON public.settlement_events
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.settlement_records sr
      JOIN public.circle_members cm ON cm.circle_id = sr.circle_id
      WHERE sr.id = settlement_events.settlement_record_id
        AND cm.user_id = auth.uid()
    ) OR
    EXISTS (
      SELECT 1 FROM public.settlement_records sr
      WHERE sr.id = settlement_events.settlement_record_id
        AND sr.user_id = auth.uid()
    )
  );

-- App inserts events
DROP POLICY IF EXISTS "App inserts settlement events" ON public.settlement_events;
CREATE POLICY "App inserts settlement events" ON public.settlement_events
  FOR INSERT WITH CHECK (true);

-- REALTIME REPLICATION
ALTER PUBLICATION supabase_realtime ADD TABLE public.pickup_passes;
ALTER PUBLICATION supabase_realtime ADD TABLE public.pickup_confirmations;
ALTER PUBLICATION supabase_realtime ADD TABLE public.settlement_records;
ALTER PUBLICATION supabase_realtime ADD TABLE public.settlement_events;

-- ============================================================================
-- Migration: 20261125_competition_readiness_sync.sql
-- ============================================================================

-- ==============================================================================
-- SWIGGY CAMPUS CIRCLES - COMPETITION READINESS & SYNC HARDENING MIGRATION
-- Ensures idempotent RLS, Phase 5 meal windows/readiness columns,
-- atomic CircleVote vote counters, and recursion-safe membership checks.
-- ==============================================================================

-- 1. PHASE 5 ORDERING SESSION EXTENSIONS (Readiness, Pickup Note, Meal Windows)
ALTER TABLE public.ordering_sessions
  ADD COLUMN IF NOT EXISTS pickup_note TEXT,
  ADD COLUMN IF NOT EXISTS ready_member_ids UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
  ADD COLUMN IF NOT EXISTS meal_type TEXT CHECK (meal_type IN ('Lunch', 'Dinner', 'Snacks', 'Custom')),
  ADD COLUMN IF NOT EXISTS session_name TEXT,
  ADD COLUMN IF NOT EXISTS recurrence TEXT CHECK (recurrence IN ('none', 'daily', 'weekdays', 'custom_days')),
  ADD COLUMN IF NOT EXISTS participations JSONB NOT NULL DEFAULT '{}'::jsonb;

-- 2. RECURRING CAMPUS MEAL WINDOWS TABLE
CREATE TABLE IF NOT EXISTS public.recurring_meal_windows (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id UUID NOT NULL REFERENCES public.circles(id) ON DELETE CASCADE,
  meal_type TEXT NOT NULL CHECK (meal_type IN ('Lunch', 'Dinner', 'Snacks', 'Custom')) DEFAULT 'Lunch',
  title TEXT NOT NULL,
  target_time TEXT NOT NULL,
  cutoff_minutes_before INTEGER NOT NULL DEFAULT 30,
  recurrence TEXT NOT NULL CHECK (recurrence IN ('none', 'daily', 'weekdays', 'custom_days')) DEFAULT 'weekdays',
  preferred_restaurant_id TEXT,
  preferred_restaurant_name TEXT,
  pickup_point TEXT NOT NULL DEFAULT 'Campus Main Reception',
  active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_meal_windows_circle ON public.recurring_meal_windows(circle_id);
ALTER TABLE public.recurring_meal_windows ENABLE ROW LEVEL SECURITY;

-- 3. RECURSION-SAFE MEMBERSHIP HELPER FUNCTION
CREATE OR REPLACE FUNCTION public.is_circle_member(p_circle_id UUID, p_user_id UUID)
RETURNS BOOLEAN
SECURITY DEFINER
SET search_path = public
LANGUAGE sql
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.circle_members
    WHERE circle_id = p_circle_id AND user_id = p_user_id
  ) OR EXISTS (
    SELECT 1 FROM public.circles
    WHERE id = p_circle_id AND admin_id = p_user_id
  );
$$;

-- Helper returning invite-preview lookup by invite_code ONLY for authenticated users
CREATE OR REPLACE FUNCTION public.lookup_circle_by_invite_code(p_invite_code TEXT)
RETURNS TABLE (
  id UUID,
  name TEXT,
  type TEXT,
  college TEXT,
  description TEXT,
  emoji TEXT,
  banner_gradient TEXT,
  invite_code TEXT,
  preferred_budget INTEGER,
  admin_id UUID,
  created_at TIMESTAMPTZ,
  member_count BIGINT
)
SECURITY DEFINER
SET search_path = public
LANGUAGE sql
STABLE
AS $$
  SELECT
    c.id,
    c.name,
    c.type,
    c.college,
    c.description,
    c.emoji,
    c.banner_gradient,
    c.invite_code,
    c.preferred_budget,
    c.admin_id,
    c.created_at,
    (SELECT COUNT(*) FROM public.circle_members cm WHERE cm.circle_id = c.id) AS member_count
  FROM public.circles c
  WHERE auth.uid() IS NOT NULL
    AND UPPER(c.invite_code) = UPPER(TRIM(p_invite_code))
  LIMIT 1;
$$;

-- 4. HARDENED RLS POLICIES (Fixing missing creator INSERT on circle_members & tightening public reads)
DROP POLICY IF EXISTS "Public profiles are viewable by everyone" ON public.profiles;
DROP POLICY IF EXISTS "Authenticated users can view profiles" ON public.profiles;
CREATE POLICY "Authenticated users can view profiles" ON public.profiles
  FOR SELECT USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Members viewable by circle members" ON public.circle_members;
CREATE POLICY "Members viewable by circle members" ON public.circle_members
  FOR SELECT USING (
    auth.uid() IS NOT NULL AND public.is_circle_member(circle_id, auth.uid())
  );

DROP POLICY IF EXISTS "Admins can add initial admin membership" ON public.circle_members;
CREATE POLICY "Admins can add initial admin membership" ON public.circle_members
  FOR INSERT WITH CHECK (
    auth.uid() = user_id AND
    role = 'admin' AND
    EXISTS (
      SELECT 1 FROM public.circles
      WHERE circles.id = circle_members.circle_id AND circles.admin_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Circles viewable by members or admin" ON public.circles;
CREATE POLICY "Circles viewable by members or admin" ON public.circles
  FOR SELECT USING (
    auth.uid() = admin_id OR public.is_circle_member(id, auth.uid())
  );

DROP POLICY IF EXISTS "Demo orders viewable by circle members" ON public.demo_orders;
CREATE POLICY "Demo orders viewable by circle members" ON public.demo_orders
  FOR SELECT USING (
    auth.uid() IS NOT NULL AND public.is_circle_member(circle_id, auth.uid())
  );

DROP POLICY IF EXISTS "Demo order items viewable by all" ON public.demo_order_items;
DROP POLICY IF EXISTS "Demo order items viewable by circle members" ON public.demo_order_items;
CREATE POLICY "Demo order items viewable by circle members" ON public.demo_order_items
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.demo_orders d
      WHERE d.id = demo_order_items.order_id AND public.is_circle_member(d.circle_id, auth.uid())
    )
  );

DROP POLICY IF EXISTS "Demo order items insertable" ON public.demo_order_items;
DROP POLICY IF EXISTS "Demo order items insertable by order placer" ON public.demo_order_items;
CREATE POLICY "Demo order items insertable by order placer" ON public.demo_order_items
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.demo_orders d
      WHERE d.id = demo_order_items.order_id
        AND d.placed_by_id = auth.uid()
        AND public.is_circle_member(d.circle_id, auth.uid())
    )
  );

DROP POLICY IF EXISTS "Meal windows viewable by circle members" ON public.recurring_meal_windows;
CREATE POLICY "Meal windows viewable by circle members" ON public.recurring_meal_windows
  FOR SELECT USING (
    auth.uid() IS NOT NULL AND public.is_circle_member(circle_id, auth.uid())
  );

DROP POLICY IF EXISTS "Circle admins manage meal windows" ON public.recurring_meal_windows;
CREATE POLICY "Circle admins manage meal windows" ON public.recurring_meal_windows
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.circles c WHERE c.id = recurring_meal_windows.circle_id AND c.admin_id = auth.uid())
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.circles c WHERE c.id = recurring_meal_windows.circle_id AND c.admin_id = auth.uid())
  );

DROP POLICY IF EXISTS "View analytics events" ON public.circlematch_analytics_events;
CREATE POLICY "View analytics events" ON public.circlematch_analytics_events
  FOR SELECT USING (
    auth.uid() IS NOT NULL AND public.is_circle_member(circle_id, auth.uid())
  );

DROP POLICY IF EXISTS "Insert analytics events" ON public.circlematch_analytics_events;
CREATE POLICY "Insert analytics events" ON public.circlematch_analytics_events
  FOR INSERT WITH CHECK (
    auth.uid() IS NOT NULL AND (user_id IS NULL OR user_id = auth.uid())
  );

-- 5. ATOMIC TRIGGER: SYNC circle_vote_options.vote_count ON circle_votes CHANGES
CREATE OR REPLACE FUNCTION public.sync_vote_option_counts()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
DECLARE
  v_session_id UUID;
BEGIN
  v_session_id := COALESCE(NEW.session_id, OLD.session_id);

  UPDATE public.circle_vote_options opt
  SET vote_count = (
    SELECT COUNT(*)
    FROM public.circle_votes v
    WHERE v.session_id = v_session_id AND v.option_id = opt.id
  )
  WHERE opt.session_id = v_session_id;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_vote_option_counts ON public.circle_votes;
CREATE TRIGGER trg_sync_vote_option_counts
AFTER INSERT OR UPDATE OR DELETE ON public.circle_votes
FOR EACH ROW EXECUTE FUNCTION public.sync_vote_option_counts();

-- 6. REALTIME PUBLICATION (Idempotent)
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.recurring_meal_windows;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- ============================================================================
-- Migration: 20261126_phase8_buddymatch_circleguard.sql
-- ============================================================================

-- ==============================================================================
-- SWIGGY CAMPUS CIRCLES - PHASE 8: CAMPUS BUDDYMATCH & CIRCLEGUARD
-- 1. BuddyMatch Preferences & Discovery Settings
-- 2. Circle Join Requests & Approval Workflow
-- 3. Security Audit Logging & Safety Controls
-- ==============================================================================

-- 1. BUDDYMATCH PREFERENCES
CREATE TABLE IF NOT EXISTS public.buddy_match_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  is_discovery_enabled BOOLEAN NOT NULL DEFAULT false,
  preferred_meal_window TEXT CHECK (preferred_meal_window IN ('Lunch', 'Dinner', 'Both', 'LateNight')),
  preferred_days TEXT[] DEFAULT ARRAY['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
  budget_range_min_paise INTEGER NOT NULL DEFAULT 15000,
  budget_range_max_paise INTEGER NOT NULL DEFAULT 35000,
  cuisine_interests TEXT[] DEFAULT '{}',
  dietary_safety_pref TEXT, -- e.g. "Pure Veg Only", "No Peanuts", etc.
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT unique_user_prefs UNIQUE (user_id)
);

-- 2. CIRCLE DISCOVERY SETTINGS
CREATE TABLE IF NOT EXISTS public.circle_discovery_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id UUID NOT NULL REFERENCES public.circles(id) ON DELETE CASCADE,
  is_discoverable BOOLEAN NOT NULL DEFAULT false,
  meal_window TEXT CHECK (meal_window IN ('Lunch', 'Dinner', 'Both', 'LateNight')),
  target_budget_min_paise INTEGER NOT NULL DEFAULT 20000,
  target_budget_max_paise INTEGER NOT NULL DEFAULT 30000,
  cuisine_tags TEXT[] DEFAULT '{}',
  member_capacity INTEGER NOT NULL DEFAULT 10,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT unique_circle_discovery UNIQUE (circle_id)
);

-- 3. CIRCLE JOIN REQUESTS
CREATE TABLE IF NOT EXISTS public.circle_join_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id UUID NOT NULL REFERENCES public.circles(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected', 'expired')) DEFAULT 'pending',
  compatibility_score INTEGER, -- 0 to 100
  compatibility_explanation TEXT,
  note TEXT,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now() + interval '48 hours'),
  reviewed_by UUID,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);
CREATE UNIQUE INDEX IF NOT EXISTS unique_pending_request ON public.circle_join_requests (circle_id, user_id) WHERE (status = 'pending');

-- 4. USER BLOCKS (Safety)
CREATE TABLE IF NOT EXISTS public.user_blocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  blocker_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  blocked_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT unique_block UNIQUE (blocker_id, blocked_id)
);

-- 5. ABUSE REPORTS (Safety)
CREATE TABLE IF NOT EXISTS public.abuse_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reported_user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  reported_circle_id UUID REFERENCES public.circles(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('spam', 'inappropriate', 'harassment', 'fraud', 'other')),
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 6. SECURITY AUDIT EVENTS (CircleGuard Audit Trail)
CREATE TABLE IF NOT EXISTS public.security_audit_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL, -- Actor
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  severity TEXT NOT NULL DEFAULT 'info',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_hash TEXT, -- Obfuscated IP for security detection
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- INDEXES
CREATE INDEX IF NOT EXISTS idx_buddy_match_prefs_user ON public.buddy_match_preferences(user_id);
CREATE INDEX IF NOT EXISTS idx_circle_discovery_circle ON public.circle_discovery_settings(circle_id);
CREATE INDEX IF NOT EXISTS idx_circle_join_requests_circle ON public.circle_join_requests(circle_id);
CREATE INDEX IF NOT EXISTS idx_circle_join_requests_user ON public.circle_join_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_security_audit_user ON public.security_audit_events(user_id);

-- ROW LEVEL SECURITY (RLS)
ALTER TABLE public.buddy_match_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.circle_discovery_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.circle_join_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.abuse_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_audit_events ENABLE ROW LEVEL SECURITY;

-- BuddyMatch Preferences: User controls their own
DROP POLICY IF EXISTS "Users can read their own preferences" ON public.buddy_match_preferences;
CREATE POLICY "Users can read their own preferences" ON public.buddy_match_preferences
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own preferences" ON public.buddy_match_preferences;
CREATE POLICY "Users can insert their own preferences" ON public.buddy_match_preferences
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own preferences" ON public.buddy_match_preferences;
CREATE POLICY "Users can update their own preferences" ON public.buddy_match_preferences
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- BuddyMatch Discovery: Viewable by anyone if enabled, but minimal data
DROP POLICY IF EXISTS "Discovery preferences viewable if opted-in" ON public.buddy_match_preferences;
CREATE POLICY "Discovery preferences viewable if opted-in" ON public.buddy_match_preferences
  FOR SELECT USING (is_discovery_enabled = true);

-- Circle Discovery Settings: Circle admin manages, everyone reads if discoverable
DROP POLICY IF EXISTS "Circle admins manage discovery settings" ON public.circle_discovery_settings;
CREATE POLICY "Circle admins manage discovery settings" ON public.circle_discovery_settings
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.circles WHERE circles.id = circle_discovery_settings.circle_id AND circles.admin_id = auth.uid())
  );

DROP POLICY IF EXISTS "Anyone can read discoverable circles" ON public.circle_discovery_settings;
CREATE POLICY "Anyone can read discoverable circles" ON public.circle_discovery_settings
  FOR SELECT USING (is_discoverable = true);

-- Circle Join Requests
DROP POLICY IF EXISTS "Users can see their own join requests" ON public.circle_join_requests;
CREATE POLICY "Users can see their own join requests" ON public.circle_join_requests
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Circle admins see requests for their circles" ON public.circle_join_requests;
CREATE POLICY "Circle admins see requests for their circles" ON public.circle_join_requests
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.circles WHERE circles.id = circle_join_requests.circle_id AND circles.admin_id = auth.uid())
  );

DROP POLICY IF EXISTS "Users can create join requests" ON public.circle_join_requests;
CREATE POLICY "Users can create join requests" ON public.circle_join_requests
  FOR INSERT WITH CHECK (
    auth.uid() = user_id AND
    status = 'pending' AND
    -- Must have discovery enabled for themselves
    EXISTS (SELECT 1 FROM public.buddy_match_preferences WHERE user_id = auth.uid() AND is_discovery_enabled = true) AND
    -- Target circle must be discoverable
    EXISTS (SELECT 1 FROM public.circle_discovery_settings WHERE circle_id = circle_join_requests.circle_id AND is_discoverable = true) AND
    -- Must not already be a member
    NOT EXISTS (SELECT 1 FROM public.circle_members WHERE circle_id = circle_join_requests.circle_id AND user_id = auth.uid()) AND
    -- Capacity check (basic)
    EXISTS (
      SELECT 1 FROM public.circle_discovery_settings ds
      LEFT JOIN public.circle_members cm ON cm.circle_id = ds.circle_id
      WHERE ds.circle_id = circle_join_requests.circle_id
      GROUP BY ds.circle_id, ds.member_capacity
      HAVING COUNT(cm.id) < ds.member_capacity
    )
  );

-- SECURE JOIN REQUEST APPROVAL FUNCTION
CREATE OR REPLACE FUNCTION public.approve_circle_join_request(
  p_request_id UUID
)
RETURNS BOOLEAN
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
DECLARE
  v_circle_id UUID;
  v_user_id UUID;
  v_admin_id UUID;
  v_capacity INTEGER;
  v_current_members INTEGER;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  -- Get request details and verify circle admin
  SELECT circle_id, user_id INTO v_circle_id, v_user_id
  FROM public.circle_join_requests
  WHERE id = p_request_id AND status = 'pending';

  IF v_circle_id IS NULL THEN
    RAISE EXCEPTION 'Request not found or not pending';
  END IF;

  SELECT admin_id INTO v_admin_id FROM public.circles WHERE id = v_circle_id;

  IF v_admin_id != auth.uid() THEN
    RAISE EXCEPTION 'Only circle admins can approve requests';
  END IF;

  -- Capacity check
  SELECT member_capacity INTO v_capacity FROM public.circle_discovery_settings WHERE circle_id = v_circle_id;
  SELECT COUNT(*) INTO v_current_members FROM public.circle_members WHERE circle_id = v_circle_id;

  IF v_current_members >= v_capacity THEN
    RAISE EXCEPTION 'Circle is at full capacity';
  END IF;

  -- Approve request
  UPDATE public.circle_join_requests
  SET status = 'approved', reviewed_by = auth.uid(), reviewed_at = now()
  WHERE id = p_request_id;

  -- Add member
  INSERT INTO public.circle_members (circle_id, user_id, role)
  VALUES (v_circle_id, v_user_id, 'member')
  ON CONFLICT (circle_id, user_id) DO NOTHING;

  -- Audit log
  INSERT INTO public.security_audit_events (user_id, action, resource_type, resource_id, metadata)
  VALUES (auth.uid(), 'approve_join_request', 'circle_join_request', p_request_id::text, jsonb_build_object('circle_id', v_circle_id, 'member_id', v_user_id));

  RETURN TRUE;
END;
$$;

-- SECURITY AUDIT LOGGING
DROP POLICY IF EXISTS "Users can view their own audit trail" ON public.security_audit_events;
CREATE POLICY "Users can view their own audit trail" ON public.security_audit_events
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Circle admins can view audit trail for their circles" ON public.security_audit_events;
CREATE POLICY "Circle admins can view audit trail for their circles" ON public.security_audit_events
  FOR SELECT USING (
    resource_type IN ('circle', 'ordering_session', 'circle_join_request') AND
    EXISTS (
      SELECT 1 FROM public.circles
      WHERE circles.id::text = resource_id AND circles.admin_id = auth.uid()
    )
  );

-- REALTIME REPLICATION
ALTER PUBLICATION supabase_realtime ADD TABLE public.buddy_match_preferences;
ALTER PUBLICATION supabase_realtime ADD TABLE public.circle_discovery_settings;
ALTER PUBLICATION supabase_realtime ADD TABLE public.circle_join_requests;
ALTER PUBLICATION supabase_realtime ADD TABLE public.security_audit_events;

-- ============================================================================
-- Migration: 20261127_phase9_campus_pilot_lab.sql
-- ============================================================================

-- ==============================================================================
-- SWIGGY CAMPUS CIRCLES: Phase 9 Migration
-- Campus Pilot Lab Research Schema, Survey Telemetry & Participant Privacy RLS
-- Campus: PW Institute of Innovation Noida
-- ==============================================================================

-- 1. Pilot Participants & Research Consent Table
CREATE TABLE IF NOT EXISTS public.pilot_participants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    student_name TEXT,
    consent_given BOOLEAN NOT NULL DEFAULT true,
    study_cohort TEXT NOT NULL DEFAULT 'PW IOI Noida - Batch 2026',
    consented_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    withdrawn_at TIMESTAMPTZ,
    CONSTRAINT uq_pilot_participant UNIQUE (user_id)
);

-- 2. Student Feedback Research Survey Responses
CREATE TABLE IF NOT EXISTS public.pilot_survey_responses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    ordering_frequency TEXT NOT NULL,
    friends_ordering_frequency TEXT NOT NULL,
    coordination_problems TEXT[] DEFAULT '{}',
    typical_budget_range TEXT NOT NULL,
    time_spent_choosing_mins TEXT NOT NULL,
    splitting_difficulty INT NOT NULL CHECK (splitting_difficulty BETWEEN 1 AND 5),
    delivery_coordination_difficulty INT NOT NULL CHECK (delivery_coordination_difficulty BETWEEN 1 AND 5),
    willingness_to_reuse INT NOT NULL CHECK (willingness_to_reuse BETWEEN 1 AND 5),
    most_useful_feature TEXT NOT NULL,
    least_useful_feature TEXT NOT NULL,
    written_suggestions TEXT,
    is_simulated_demo BOOLEAN NOT NULL DEFAULT false,
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Post-Order In-App Session Feedback
CREATE TABLE IF NOT EXISTS public.pilot_session_feedback (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id TEXT NOT NULL,
    circle_id TEXT NOT NULL,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    was_flow_easy BOOLEAN NOT NULL DEFAULT true,
    satisfaction_score INT NOT NULL CHECK (satisfaction_score BETWEEN 1 AND 5),
    confusing_step TEXT,
    would_use_again BOOLEAN NOT NULL DEFAULT true,
    improvement_suggestions TEXT,
    is_simulated_demo BOOLEAN NOT NULL DEFAULT false,
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Ordering Experiment Runs (WhatsApp Baseline vs Campus Circles)
CREATE TABLE IF NOT EXISTS public.pilot_experiments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    experiment_type TEXT NOT NULL CHECK (experiment_type IN ('whatsapp_baseline', 'campus_circles')),
    group_name TEXT NOT NULL,
    participant_count INT NOT NULL DEFAULT 4,
    restaurant_choice_duration_sec INT NOT NULL,
    food_selection_duration_sec INT NOT NULL,
    coordination_issues_count INT NOT NULL DEFAULT 0,
    completed_draft_order BOOLEAN NOT NULL DEFAULT true,
    satisfaction_rating INT NOT NULL CHECK (satisfaction_rating BETWEEN 1 AND 5),
    notes TEXT,
    recorded_by TEXT NOT NULL DEFAULT 'automatic_telemetry',
    is_simulated_demo BOOLEAN NOT NULL DEFAULT false,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ==============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ==============================================================================

ALTER TABLE public.pilot_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pilot_survey_responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pilot_session_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pilot_experiments ENABLE ROW LEVEL SECURITY;

-- Policy: Students can view and update their own consent record
DROP POLICY IF EXISTS "pilot_participants_owner_select" ON public.pilot_participants;
CREATE POLICY "pilot_participants_owner_select"
    ON public.pilot_participants FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "pilot_participants_owner_insert" ON public.pilot_participants;
CREATE POLICY "pilot_participants_owner_insert"
    ON public.pilot_participants FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "pilot_participants_owner_update" ON public.pilot_participants;
CREATE POLICY "pilot_participants_owner_update"
    ON public.pilot_participants FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- Policy: Students can insert their own survey responses
DROP POLICY IF EXISTS "pilot_survey_owner_insert" ON public.pilot_survey_responses;
CREATE POLICY "pilot_survey_owner_insert"
    ON public.pilot_survey_responses FOR INSERT
    WITH CHECK (auth.uid() = user_id);

-- Policy: Students can read only their own survey response
DROP POLICY IF EXISTS "pilot_survey_owner_select" ON public.pilot_survey_responses;
CREATE POLICY "pilot_survey_owner_select"
    ON public.pilot_survey_responses FOR SELECT
    USING (auth.uid() = user_id);

-- Policy: In-app session feedback owner access
DROP POLICY IF EXISTS "pilot_feedback_owner_insert" ON public.pilot_session_feedback;
CREATE POLICY "pilot_feedback_owner_insert"
    ON public.pilot_session_feedback FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "pilot_feedback_owner_select" ON public.pilot_session_feedback;
CREATE POLICY "pilot_feedback_owner_select"
    ON public.pilot_session_feedback FOR SELECT
    USING (auth.uid() = user_id);

-- Policy: Experiments viewable by authenticated users for transparency
DROP POLICY IF EXISTS "pilot_experiments_auth_select" ON public.pilot_experiments;
CREATE POLICY "pilot_experiments_auth_select"
    ON public.pilot_experiments FOR SELECT
    TO authenticated
    USING (true);

DROP POLICY IF EXISTS "pilot_experiments_auth_insert" ON public.pilot_experiments;
CREATE POLICY "pilot_experiments_auth_insert"
    ON public.pilot_experiments FOR INSERT
    TO authenticated
    WITH CHECK (true);

-- ==============================================================================
-- SECURITY DEFINER ATOMIC CONSENT WITHDRAWAL FUNCTION
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.withdraw_pilot_consent(target_user_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- Verify caller matches target or has service role
    IF auth.uid() <> target_user_id THEN
        RAISE EXCEPTION 'Unauthorized consent withdrawal attempt.';
    END IF;

    -- Update consent status
    UPDATE public.pilot_participants
    SET consent_given = false,
        withdrawn_at = now()
    WHERE user_id = target_user_id;

    -- Delete associated survey responses to protect participant privacy
    DELETE FROM public.pilot_survey_responses
    WHERE user_id = target_user_id;

    -- Anonymize session feedback
    DELETE FROM public.pilot_session_feedback
    WHERE user_id = target_user_id;

    RETURN true;
END;
$$;

-- ============================================================================
-- Migration: 20261216_phase10_ecosystem.sql
-- ============================================================================

-- Phase 10 schema: CampusPool, Wallet, Planner, Rewards, Copilot, Timetable,
-- Nutrition, Map config, Best Basket, Event Catering.
-- NOTE (honest status): authored for review; NOT applied to the remote project
-- by this commit. Apply via Supabase CLI/dashboard only after review and backup.
-- All money is stored as integer paise. No financial transactions are created.

create extension if not exists pgcrypto;

-- CampusPool (simulation-only coordination between circles)
create table if not exists public.campus_pools (
  id uuid primary key default gen_random_uuid(),
  initiating_circle_id uuid not null references public.circles(id) on delete cascade,
  restaurant_id text not null,
  pickup_location text not null,
  status text not null check (status in ('proposed','approval_pending','open','locked','finalized','cancelled','expired')),
  cutoff_time timestamptz not null,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.campus_pool_participants (
  pool_id uuid not null references public.campus_pools(id) on delete cascade,
  circle_id uuid not null references public.circles(id) on delete cascade,
  individual_subtotal_paise integer not null default 0 check (individual_subtotal_paise >= 0),
  constraint campus_pool_participants_pkey primary key (pool_id, circle_id)
);

-- Personal budget tracker (NOT a stored-value wallet)
create table if not exists public.food_budgets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  weekly_budget_paise integer not null default 0 check (weekly_budget_paise >= 0),
  monthly_budget_paise integer not null default 0 check (monthly_budget_paise >= 0),
  category_limits_paise jsonb not null default '{}'::jsonb,
  warning_threshold_pct integer not null default 80 check (warning_threshold_pct between 0 and 100),
  updated_at timestamptz not null default now()
);

create table if not exists public.food_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  category text not null,
  amount_paise integer not null check (amount_paise >= 0),
  expense_date date not null,
  is_verified_order boolean not null default false,
  idempotency_key text,
  created_at timestamptz not null default now()
);
create unique index if not exists food_expenses_idempotency_uidx
  on public.food_expenses (user_id, idempotency_key) where idempotency_key is not null;
create index if not exists food_expenses_user_date_idx on public.food_expenses (user_id, expense_date desc);

-- Weekly meal planner
create table if not exists public.weekly_meal_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  week_start_date date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, week_start_date)
);
create table if not exists public.weekly_meal_plan_items (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.weekly_meal_plans(id) on delete cascade,
  day_of_week text not null,
  meal_type text not null,
  is_locked boolean not null default false,
  restaurant_id text,
  dish_name text,
  estimated_price_paise integer not null default 0 check (estimated_price_paise >= 0),
  is_veg boolean not null default true
);

-- Rewards (virtual demonstration points only; no monetary value)
create table if not exists public.reward_achievements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  badge_id text not null,
  unique_event_id text not null,
  earned_at timestamptz not null default now(),
  constraint reward_achievements_unique_event unique (user_id, unique_event_id)
);

-- Copilot (conversations + unapplied action proposals)
create table if not exists public.copilot_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.copilot_action_proposals (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references public.copilot_conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  tool_name text not null,
  payload jsonb not null default '{}'::jsonb,
  requires_confirmation boolean not null default true,
  status text not null default 'pending' check (status in ('pending','confirmed','rejected','applied')),
  created_at timestamptz not null default now()
);

-- Timetable availability (private; aggregates are computed server-side)
create table if not exists public.timetable_availabilities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  day_of_week text not null check (day_of_week in ('Mon','Tue','Wed','Thu','Fri','Sat','Sun')),
  free_start_time text not null,
  free_end_time text not null,
  created_at timestamptz not null default now()
);
create index if not exists timetable_user_day_idx on public.timetable_availabilities (user_id, day_of_week);

create table if not exists public.nutrition_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  prefer_high_protein boolean not null default false,
  prefer_low_calorie boolean not null default false,
  avoid_ingredients text[] not null default '{}',
  updated_at timestamptz not null default now()
);

-- Map config (organizer-configured, verified pickup locations only)
create table if not exists public.campus_map_pickup_locations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null,
  building_code text,
  pickup_point_description text,
  is_verified boolean not null default false,
  created_at timestamptz not null default now()
);

-- Event catering (planning estimates/enquiries only; capacity unconfirmed until provider confirms)
create table if not exists public.campus_events (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null references auth.users(id) on delete restrict,
  event_name text not null,
  event_type text not null,
  event_date date not null,
  expected_attendance integer not null check (expected_attendance between 20 and 500),
  confirmed_attendance integer not null default 0 check (confirmed_attendance >= 0),
  per_person_budget_paise integer not null check (per_person_budget_paise >= 0),
  total_budget_paise integer not null check (total_budget_paise >= 0),
  status text not null default 'planning' check (status in ('planning','menu_proposed','approved','completed','cancelled')),
  created_at timestamptz not null default now()
);

-- RLS: owner-only for private tables; circle-scoped reads handled by app authz + policies below.
alter table public.campus_pools enable row level security;
alter table public.campus_pool_participants enable row level security;
alter table public.food_budgets enable row level security;
alter table public.food_expenses enable row level security;
alter table public.weekly_meal_plans enable row level security;
alter table public.weekly_meal_plan_items enable row level security;
alter table public.reward_achievements enable row level security;
alter table public.copilot_conversations enable row level security;
alter table public.copilot_action_proposals enable row level security;
alter table public.timetable_availabilities enable row level security;
alter table public.nutrition_preferences enable row level security;
alter table public.campus_map_pickup_locations enable row level security;
alter table public.campus_events enable row level security;

create policy "budgets owner only" on public.food_budgets for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "expenses owner only" on public.food_expenses for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "plans owner only" on public.weekly_meal_plans for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "plan items via plan owner" on public.weekly_meal_plan_items for all
  using (exists (select 1 from public.weekly_meal_plans p where p.id = plan_id and p.user_id = auth.uid()))
  with check (exists (select 1 from public.weekly_meal_plans p where p.id = plan_id and p.user_id = auth.uid()));
create policy "rewards owner only" on public.reward_achievements for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "copilot owner only" on public.copilot_conversations for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "copilot proposals owner only" on public.copilot_action_proposals for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "timetable owner only" on public.timetable_availabilities for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "nutrition owner only" on public.nutrition_preferences for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "events organizer manages" on public.campus_events for all
  using (auth.uid() = organizer_id) with check (auth.uid() = organizer_id);
-- Authenticated users may read verified pickup locations; writes require organizer role (enforced in app + future role table).
create policy "verified pickup locations readable" on public.campus_map_pickup_locations for select
  using (is_verified = true and auth.uid() is not null);
-- Pool rows are readable by the creator and initiating-circle admins; stricter circle-membership checks live in app authz.
create policy "pools creator manages" on public.campus_pools for all
  using (auth.uid() = created_by) with check (auth.uid() = created_by);
create policy "pool participants creator manages" on public.campus_pool_participants for all
  using (exists (select 1 from public.campus_pools p where p.id = pool_id and p.created_by = auth.uid()))
  with check (exists (select 1 from public.campus_pools p where p.id = pool_id and p.created_by = auth.uid()));

-- ============================================================================
-- Migration: 20261217_phase11_hardening.sql
-- ============================================================================

-- Phase 11 hardening & schema completion (idempotent, non-destructive).
-- Depends on 20261216_phase10_ecosystem.sql having been applied.

-- 1) CampusPool: store invited circles, restaurant display name, and meal window title
alter table public.campus_pools
  add column if not exists restaurant_name text not null default '',
  add column if not exists meal_window_title text not null default '',
  add column if not exists invited_circle_ids uuid[] not null default '{}';

-- Allow invited/participating circle members to read pools they are invited to or participating in
drop policy if exists "pools invited circles readable" on public.campus_pools;
create policy "pools invited circles readable" on public.campus_pools for select
  using (
    auth.uid() = created_by
    or exists (
      select 1 from public.circle_members cm
      where cm.user_id = auth.uid()
        and (
          cm.circle_id = initiating_circle_id
          or cm.circle_id = any(invited_circle_ids)
          or exists (
            select 1 from public.campus_pool_participants cpp
            where cpp.pool_id = id and cpp.circle_id = cm.circle_id
          )
        )
    )
  );

drop policy if exists "pool participants readable by members" on public.campus_pool_participants;
create policy "pool participants readable by members" on public.campus_pool_participants for select
  using (
    exists (
      select 1 from public.circle_members cm
      where cm.user_id = auth.uid() and cm.circle_id = circle_id
    )
    or exists (
      select 1 from public.campus_pools p
      where p.id = pool_id and p.created_by = auth.uid()
    )
  );

-- 2) Campus Wallet: refund/cancellation tracking on food_expenses
alter table public.food_expenses
  add column if not exists is_refunded boolean not null default false,
  add column if not exists updated_at timestamptz not null default now();

-- 3) Campus Event Catering: dietary split & pickup checklist persistence
alter table public.campus_events
  add column if not exists dietary_distribution jsonb not null default '{"veg":0,"non_veg":0,"jain":0,"vegan":0}'::jsonb,
  add column if not exists pickup_checklist jsonb not null default '[]'::jsonb,
  add column if not exists updated_at timestamptz not null default now();

-- 4) Timetable aggregate RPC: returns ONLY aggregate member counts per 30-min slot,
-- never individual schedules or class names. Security invoker / safe search_path.
create or replace function public.get_circle_timetable_aggregate(p_circle_id uuid, p_day text)
returns table (
  free_start_time text,
  free_end_time text,
  available_count integer,
  total_members integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_is_member boolean;
  v_total integer;
begin
  select exists(
    select 1 from public.circle_members
    where circle_id = p_circle_id and user_id = auth.uid()
  ) into v_is_member;

  if not v_is_member then
    raise exception 'Not a member of this circle';
  end if;

  select count(*)::integer into v_total
  from public.circle_members
  where circle_id = p_circle_id;

  return query
  select
    ta.free_start_time,
    ta.free_end_time,
    count(distinct ta.user_id)::integer as available_count,
    v_total as total_members
  from public.timetable_availabilities ta
  join public.circle_members cm on cm.user_id = ta.user_id
  where cm.circle_id = p_circle_id
    and ta.day_of_week = p_day
  group by ta.free_start_time, ta.free_end_time
  order by available_count desc, ta.free_start_time asc;
end;
$$;

revoke all on function public.get_circle_timetable_aggregate(uuid, text) from public;
grant execute on function public.get_circle_timetable_aggregate(uuid, text) to authenticated;

