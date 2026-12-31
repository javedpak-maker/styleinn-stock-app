-- ============================================================================
-- StyleInn Stock — Multi-Tenant Inventory, Stock & Supplier Management Schema
-- styleinn.co.uk | Strict Row Level Security (RLS)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. BUSINESSES TABLE
CREATE TABLE IF NOT EXISTS public.businesses (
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

-- 2. SUPPLIERS TABLE
CREATE TABLE IF NOT EXISTS public.suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name text NOT NULL,
  phone text NOT NULL DEFAULT '',
  city text NOT NULL DEFAULT '',
  opening_balance numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. PRODUCTS TABLE
CREATE TABLE IF NOT EXISTS public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  sku text NOT NULL,
  name text NOT NULL,
  category text NOT NULL DEFAULT 'General',
  unit text NOT NULL DEFAULT 'Pcs' CHECK (unit IN ('Pcs', 'Box', 'Kg', 'Meter', 'Litre', 'Carton')),
  purchase_price numeric NOT NULL DEFAULT 0 CHECK (purchase_price >= 0),
  sale_price numeric NOT NULL DEFAULT 0 CHECK (sale_price >= 0),
  current_stock numeric NOT NULL DEFAULT 0,
  min_stock_alert numeric NOT NULL DEFAULT 5 CHECK (min_stock_alert >= 0),
  supplier_id uuid REFERENCES public.suppliers(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 4. STOCK MOVEMENTS TABLE
CREATE TABLE IF NOT EXISTS public.stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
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
CREATE INDEX IF NOT EXISTS idx_businesses_owner_user ON public.businesses(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_suppliers_business ON public.suppliers(business_id);
CREATE INDEX IF NOT EXISTS idx_products_business ON public.products(business_id);
CREATE INDEX IF NOT EXISTS idx_products_sku ON public.products(business_id, sku);
CREATE INDEX IF NOT EXISTS idx_movements_business_date ON public.stock_movements(business_id, movement_date DESC);
CREATE INDEX IF NOT EXISTS idx_movements_product ON public.stock_movements(product_id);

-- ============================================================================
-- HELPER FUNCTION: CHECK SUPER ADMIN
-- Replace 'admin@styleinn.co.uk' with your VITE_SUPER_ADMIN_EMAIL if different
-- ============================================================================
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT lower(coalesce(auth.jwt() ->> 'email', '')) = lower('admin@styleinn.co.uk');
$$;

-- HELPER FUNCTION: CHECK BUSINESS OWNERSHIP
CREATE OR REPLACE FUNCTION public.owns_business(target_business_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.businesses b
    WHERE b.id = target_business_id
      AND b.owner_user_id = auth.uid()
      AND b.is_active = true
  );
$$;

-- ============================================================================
-- ENABLE STRICT ROW LEVEL SECURITY (RLS)
-- ============================================================================
ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;

-- BUSINESSES POLICIES
DROP POLICY IF EXISTS "businesses_select_own_or_admin" ON public.businesses;
CREATE POLICY "businesses_select_own_or_admin"
  ON public.businesses FOR SELECT
  USING (owner_user_id = auth.uid() OR public.is_super_admin());

DROP POLICY IF EXISTS "businesses_insert_admin" ON public.businesses;
CREATE POLICY "businesses_insert_admin"
  ON public.businesses FOR INSERT
  WITH CHECK (public.is_super_admin() OR owner_user_id = auth.uid());

DROP POLICY IF EXISTS "businesses_update_own_or_admin" ON public.businesses;
CREATE POLICY "businesses_update_own_or_admin"
  ON public.businesses FOR UPDATE
  USING (owner_user_id = auth.uid() OR public.is_super_admin())
  WITH CHECK (owner_user_id = auth.uid() OR public.is_super_admin());

DROP POLICY IF EXISTS "businesses_delete_admin" ON public.businesses;
CREATE POLICY "businesses_delete_admin"
  ON public.businesses FOR DELETE
  USING (public.is_super_admin());

-- SUPPLIERS POLICIES
DROP POLICY IF EXISTS "suppliers_tenant_isolation" ON public.suppliers;
CREATE POLICY "suppliers_tenant_isolation"
  ON public.suppliers FOR ALL
  USING (public.owns_business(business_id) OR public.is_super_admin())
  WITH CHECK (public.owns_business(business_id) OR public.is_super_admin());

-- PRODUCTS POLICIES
DROP POLICY IF EXISTS "products_tenant_isolation" ON public.products;
CREATE POLICY "products_tenant_isolation"
  ON public.products FOR ALL
  USING (public.owns_business(business_id) OR public.is_super_admin())
  WITH CHECK (public.owns_business(business_id) OR public.is_super_admin());

-- STOCK MOVEMENTS POLICIES
DROP POLICY IF EXISTS "movements_tenant_isolation" ON public.stock_movements;
CREATE POLICY "movements_tenant_isolation"
  ON public.stock_movements FOR ALL
  USING (public.owns_business(business_id) OR public.is_super_admin())
  WITH CHECK (public.owns_business(business_id) OR public.is_super_admin());
