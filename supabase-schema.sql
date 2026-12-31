-- ============================================================================
-- StyleInn Stock — Multi-Tenant Inventory, Stock & Supplier Management Schema
-- styleinn.co.uk | Strict Row Level Security (RLS)
-- Isolated with stock_* prefix in shared StyleInn Supabase database
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. STOCK BUSINESSES TABLE
CREATE TABLE IF NOT EXISTS public.stock_businesses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  owner_email text,
  name text NOT NULL,
  owner_name text NOT NULL,
  phone text NOT NULL DEFAULT '',
  city text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  logo_url text,
  owner_pin text NOT NULL DEFAULT '1234',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. STOCK SUPPLIERS TABLE
CREATE TABLE IF NOT EXISTS public.stock_suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.stock_businesses(id) ON DELETE CASCADE,
  name text NOT NULL,
  phone text NOT NULL DEFAULT '',
  city text NOT NULL DEFAULT '',
  opening_balance numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. STOCK PRODUCTS TABLE
CREATE TABLE IF NOT EXISTS public.stock_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.stock_businesses(id) ON DELETE CASCADE,
  sku text NOT NULL,
  name text NOT NULL,
  category text NOT NULL DEFAULT 'General',
  unit text NOT NULL DEFAULT 'Pcs' CHECK (unit IN ('Pcs', 'Box', 'Kg', 'Meter', 'Litre', 'Carton')),
  purchase_price numeric NOT NULL DEFAULT 0 CHECK (purchase_price >= 0),
  sale_price numeric NOT NULL DEFAULT 0 CHECK (sale_price >= 0),
  current_stock numeric NOT NULL DEFAULT 0,
  min_stock_alert numeric NOT NULL DEFAULT 5 CHECK (min_stock_alert >= 0),
  supplier_id uuid REFERENCES public.stock_suppliers(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 4. STOCK MOVEMENTS TABLE
CREATE TABLE IF NOT EXISTS public.stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.stock_businesses(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.stock_products(id) ON DELETE CASCADE,
  movement_type text NOT NULL CHECK (movement_type IN ('in', 'out', 'adjustment')),
  quantity numeric NOT NULL,
  unit_price numeric NOT NULL DEFAULT 0,
  total_value numeric NOT NULL DEFAULT 0,
  party_name text NOT NULL DEFAULT '',
  reference_no text NOT NULL DEFAULT '',
  note text NOT NULL DEFAULT '',
  movement_date timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- INDEXES FOR FAST MULTI-TENANT QUERIES
CREATE INDEX IF NOT EXISTS idx_stock_businesses_owner_user ON public.stock_businesses(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_stock_suppliers_business ON public.stock_suppliers(business_id);
CREATE INDEX IF NOT EXISTS idx_stock_products_business ON public.stock_products(business_id);
CREATE INDEX IF NOT EXISTS idx_stock_products_sku ON public.stock_products(business_id, sku);
CREATE INDEX IF NOT EXISTS idx_stock_movements_business_date ON public.stock_movements(business_id, movement_date DESC);
CREATE INDEX IF NOT EXISTS idx_stock_movements_product ON public.stock_movements(product_id);

-- HELPER FUNCTIONS
CREATE OR REPLACE FUNCTION public.is_stock_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT lower(coalesce(auth.jwt() ->> 'email', '')) = lower('javedpak@gmail.com');
$$;

CREATE OR REPLACE FUNCTION public.owns_stock_business(target_business_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.stock_businesses b
    WHERE b.id = target_business_id
      AND b.owner_user_id = auth.uid()
      AND b.is_active = true
  );
$$;

-- ENABLE STRICT ROW LEVEL SECURITY (RLS)
ALTER TABLE public.stock_businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "stock_businesses_select" ON public.stock_businesses;
CREATE POLICY "stock_businesses_select"
  ON public.stock_businesses FOR SELECT
  USING (owner_user_id = auth.uid() OR public.is_stock_super_admin());

DROP POLICY IF EXISTS "stock_businesses_insert" ON public.stock_businesses;
CREATE POLICY "stock_businesses_insert"
  ON public.stock_businesses FOR INSERT
  WITH CHECK (public.is_stock_super_admin() OR owner_user_id = auth.uid());

DROP POLICY IF EXISTS "stock_businesses_update" ON public.stock_businesses;
CREATE POLICY "stock_businesses_update"
  ON public.stock_businesses FOR UPDATE
  USING (owner_user_id = auth.uid() OR public.is_stock_super_admin())
  WITH CHECK (owner_user_id = auth.uid() OR public.is_stock_super_admin());

DROP POLICY IF EXISTS "stock_businesses_delete" ON public.stock_businesses;
CREATE POLICY "stock_businesses_delete"
  ON public.stock_businesses FOR DELETE
  USING (public.is_stock_super_admin());

DROP POLICY IF EXISTS "stock_suppliers_isolation" ON public.stock_suppliers;
CREATE POLICY "stock_suppliers_isolation"
  ON public.stock_suppliers FOR ALL
  USING (public.owns_stock_business(business_id) OR public.is_stock_super_admin())
  WITH CHECK (public.owns_stock_business(business_id) OR public.is_stock_super_admin());

DROP POLICY IF EXISTS "stock_products_isolation" ON public.stock_products;
CREATE POLICY "stock_products_isolation"
  ON public.stock_products FOR ALL
  USING (public.owns_stock_business(business_id) OR public.is_stock_super_admin())
  WITH CHECK (public.owns_stock_business(business_id) OR public.is_stock_super_admin());

DROP POLICY IF EXISTS "stock_movements_isolation" ON public.stock_movements;
CREATE POLICY "stock_movements_isolation"
  ON public.stock_movements FOR ALL
  USING (public.owns_stock_business(business_id) OR public.is_stock_super_admin())
  WITH CHECK (public.owns_stock_business(business_id) OR public.is_stock_super_admin());
