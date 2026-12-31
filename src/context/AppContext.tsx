import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { User } from '@supabase/supabase-js';
import {
  AppMode,
  Business,
  FullBackupSnapshot,
  MovementType,
  Product,
  StockMovement,
  Supplier,
} from '../types';
import { isSupabaseConfigured, supabase, SUPER_ADMIN_EMAIL } from '../lib/supabase';
import { DEMO_BUSINESS, DEMO_MOVEMENTS, DEMO_PRODUCTS, DEMO_SUPPLIERS } from '../lib/demoData';
import { cacheTenantData, enqueueSyncAction, loadCachedTenantData } from '../lib/offlineDb';
import { useOfflineSync } from '../hooks/useOfflineSync';
import { useToast } from './ToastContext';

const DEMO_STORAGE_KEY = 'styleinn_stock_demo_v1';

interface DemoStorageState {
  business: Business;
  suppliers: Supplier[];
  products: Product[];
  movements: StockMovement[];
}

function loadDemoFromStorage(): DemoStorageState {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoStorageState;
      if (parsed?.business && Array.isArray(parsed.products)) {
        return parsed;
      }
    }
  } catch {
    // ignore corrupted storage
  }
  return {
    business: DEMO_BUSINESS,
    suppliers: DEMO_SUPPLIERS,
    products: DEMO_PRODUCTS,
    movements: DEMO_MOVEMENTS,
  };
}

function saveDemoToStorage(state: DemoStorageState) {
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

interface AppContextValue {
  user: User | null;
  isLoading: boolean;
  isDemo: boolean;
  isSuperAdmin: boolean;
  appMode: AppMode;
  business: Business | null;
  suppliers: Supplier[];
  products: Product[];
  movements: StockMovement[];
  isOnline: boolean;
  pendingSyncCount: number;
  isSyncing: boolean;
  enterDemoMode: () => void;
  exitDemoMode: () => void;
  resetDemoData: () => void;
  signOut: () => Promise<void>;
  switchToStorekeeper: () => void;
  unlockOwnerMode: (pin: string) => boolean;
  addProduct: (product: Omit<Product, 'id' | 'business_id' | 'created_at'>) => Promise<Product>;
  updateProduct: (id: string, updates: Partial<Product>) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
  addSupplier: (supplier: Omit<Supplier, 'id' | 'business_id' | 'created_at'>) => Promise<Supplier>;
  updateSupplier: (id: string, updates: Partial<Supplier>) => Promise<void>;
  deleteSupplier: (id: string) => Promise<void>;
  recordStockMovement: (input: {
    product_id: string;
    movement_type: MovementType;
    quantity: number;
    unit_price: number;
    party_name: string;
    reference_no: string;
    note: string;
    movement_date?: string;
  }) => Promise<StockMovement>;
  updateBusinessSettings: (updates: Partial<Business>) => Promise<void>;
  restoreFromBackup: (snapshot: FullBackupSnapshot) => Promise<void>;
  reloadTenantData: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { showToast } = useToast();
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isDemo, setIsDemo] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('demo') === 'true') return true;
    return sessionStorage.getItem('styleinn_demo_active') === 'true';
  });
  const [appMode, setAppMode] = useState<AppMode>('owner');

  const [business, setBusiness] = useState<Business | null>(null);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);

  const { isOnline, pendingCount, isSyncing, refreshPendingCount } = useOfflineSync(isDemo);

  const isSuperAdmin = Boolean(
    !isDemo && user?.email && user.email.toLowerCase() === SUPER_ADMIN_EMAIL
  );

  // Sync demo data to localStorage
  useEffect(() => {
    if (isDemo && business) {
      saveDemoToStorage({ business, suppliers, products, movements });
    }
  }, [isDemo, business, suppliers, products, movements]);

  const hydrateDemo = useCallback(() => {
    const demo = loadDemoFromStorage();
    setBusiness(demo.business);
    setSuppliers(demo.suppliers);
    setProducts(demo.products);
    setMovements(demo.movements);
  }, []);

  const loadSupabaseTenant = useCallback(
    async (authUser: User) => {
      if (!supabase) return;
      try {
        const { data: biz, error: bizErr } = await supabase
          .from('stock_businesses')
          .select('*')
          .eq('owner_user_id', authUser.id)
          .maybeSingle();

        if (bizErr) throw bizErr;

        if (!biz) {
          // Super Admin without an own tenant business can still access /super-admin
          setBusiness(null);
          setSuppliers([]);
          setProducts([]);
          setMovements([]);
          return;
        }

        if (!biz.is_active) {
          showToast('Your business account is currently suspended. Contact Style Inn support.', 'error');
        }

        const [supRes, prodRes, movRes] = await Promise.all([
          supabase.from('stock_suppliers').select('*').eq('business_id', biz.id).order('created_at', { ascending: false }),
          supabase.from('stock_products').select('*').eq('business_id', biz.id).order('created_at', { ascending: false }),
          supabase
            .from('stock_movements')
            .select('*')
            .eq('business_id', biz.id)
            .order('movement_date', { ascending: false })
            .limit(500),
        ]);

        const loadedBusiness = biz as Business;
        const loadedSuppliers = (supRes.data || []) as Supplier[];
        const loadedProducts = (prodRes.data || []) as Product[];
        const loadedMovements = (movRes.data || []) as StockMovement[];

        setBusiness(loadedBusiness);
        setSuppliers(loadedSuppliers);
        setProducts(loadedProducts);
        setMovements(loadedMovements);
        localStorage.setItem('styleinn_last_business_id', loadedBusiness.id);
        await cacheTenantData(loadedBusiness, loadedSuppliers, loadedProducts, loadedMovements);
      } catch {
        // Offline fallback from Dexie
        const lastBizId = localStorage.getItem('styleinn_last_business_id');
        if (lastBizId) {
          const cached = await loadCachedTenantData(lastBizId);
          if (cached.business) {
            setBusiness(cached.business);
            setSuppliers(cached.suppliers);
            setProducts(cached.products);
            setMovements(cached.movements);
            showToast('Loaded offline cached data.', 'warning');
          }
        }
      }
    },
    [showToast]
  );

  // Initialize auth & demo mode
  useEffect(() => {
    let mounted = true;

    const init = async () => {
      const params = new URLSearchParams(window.location.search);
      const wantsDemo = params.get('demo') === 'true';

      if (wantsDemo || isDemo) {
        sessionStorage.setItem('styleinn_demo_active', 'true');
        setIsDemo(true);
        hydrateDemo();
        setIsLoading(false);
        return;
      }

      if (!isSupabaseConfigured || !supabase) {
        // Graceful fallback to Live Demo Mode if Supabase env vars are missing
        sessionStorage.setItem('styleinn_demo_active', 'true');
        setIsDemo(true);
        hydrateDemo();
        setIsLoading(false);
        return;
      }

      const { data } = await supabase.auth.getSession();
      if (!mounted) return;
      const sessionUser = data.session?.user ?? null;
      setUser(sessionUser);
      if (sessionUser) {
        await loadSupabaseTenant(sessionUser);
      }
      setIsLoading(false);
    };

    void init();

    if (!supabase) return () => { mounted = false; };

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUser = session?.user ?? null;
      setUser(nextUser);
      if (nextUser) {
        sessionStorage.removeItem('styleinn_demo_active');
        setIsDemo(false);
        void loadSupabaseTenant(nextUser);
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [hydrateDemo, isDemo, loadSupabaseTenant]);

  const enterDemoMode = useCallback(() => {
    sessionStorage.setItem('styleinn_demo_active', 'true');
    setIsDemo(true);
    setAppMode('owner');
    hydrateDemo();
    showToast('Entered Live Demo Mode — Ravi Hardware Traders', 'success');
  }, [hydrateDemo, showToast]);

  const exitDemoMode = useCallback(() => {
    sessionStorage.removeItem('styleinn_demo_active');
    setIsDemo(false);
    setBusiness(null);
    setSuppliers([]);
    setProducts([]);
    setMovements([]);
  }, []);

  const resetDemoData = useCallback(() => {
    localStorage.removeItem(DEMO_STORAGE_KEY);
    hydrateDemo();
    showToast('Demo data restored to default Ravi Hardware dataset.', 'success');
  }, [hydrateDemo, showToast]);

  const signOut = useCallback(async () => {
    if (isDemo) {
      exitDemoMode();
      return;
    }
    if (supabase) {
      await supabase.auth.signOut();
    }
    setUser(null);
    setBusiness(null);
    setSuppliers([]);
    setProducts([]);
    setMovements([]);
    setAppMode('owner');
  }, [exitDemoMode, isDemo]);

  const switchToStorekeeper = useCallback(() => {
    setAppMode('storekeeper');
    showToast('Switched to Storekeeper Mode (Costs & Reports locked)', 'info');
  }, [showToast]);

  const unlockOwnerMode = useCallback(
    (pin: string) => {
      const expected = business?.owner_pin || '1234';
      if (pin === expected) {
        setAppMode('owner');
        showToast('Owner Mode unlocked', 'success');
        return true;
      }
      return false;
    },
    [business?.owner_pin, showToast]
  );

  const persistUpsert = async (
    table: 'stock_products' | 'stock_suppliers' | 'stock_movements' | 'stock_businesses',
    record: Record<string, unknown>
  ) => {
    if (isDemo || !supabase) return;
    if (!navigator.onLine) {
      await enqueueSyncAction({ table, action: 'upsert', payload: record });
      await refreshPendingCount();
      return;
    }
    const { error } = await supabase.from(table).upsert(record);
    if (error) {
      await enqueueSyncAction({ table, action: 'upsert', payload: record });
      await refreshPendingCount();
    }
  };

  const persistDelete = async (
    table: 'stock_products' | 'stock_suppliers' | 'stock_movements',
    id: string
  ) => {
    if (isDemo || !supabase) return;
    if (!navigator.onLine) {
      await enqueueSyncAction({ table, action: 'delete', payload: { id } });
      await refreshPendingCount();
      return;
    }
    const { error } = await supabase.from(table).delete().eq('id', id);
    if (error) {
      await enqueueSyncAction({ table, action: 'delete', payload: { id } });
      await refreshPendingCount();
    }
  };

  const addProduct = async (input: Omit<Product, 'id' | 'business_id' | 'created_at'>): Promise<Product> => {
    if (!business) throw new Error('No active business');
    const created: Product = {
      ...input,
      id: crypto.randomUUID(),
      business_id: business.id,
      created_at: new Date().toISOString(),
    };
    setProducts((prev) => [created, ...prev]);
    await persistUpsert('stock_products', created as unknown as Record<string, unknown>);
    return created;
  };

  const updateProduct = async (id: string, updates: Partial<Product>) => {
    let updatedItem: Product | undefined;
    setProducts((prev) =>
      prev.map((p) => {
        if (p.id === id) {
          updatedItem = { ...p, ...updates };
          return updatedItem;
        }
        return p;
      })
    );
    if (updatedItem) {
      await persistUpsert('stock_products', updatedItem as unknown as Record<string, unknown>);
    }
  };

  const deleteProduct = async (id: string) => {
    setProducts((prev) => prev.filter((p) => p.id !== id));
    await persistDelete('stock_products', id);
  };

  const addSupplier = async (input: Omit<Supplier, 'id' | 'business_id' | 'created_at'>): Promise<Supplier> => {
    if (!business) throw new Error('No active business');
    const created: Supplier = {
      ...input,
      id: crypto.randomUUID(),
      business_id: business.id,
      created_at: new Date().toISOString(),
    };
    setSuppliers((prev) => [created, ...prev]);
    await persistUpsert('stock_suppliers', created as unknown as Record<string, unknown>);
    return created;
  };

  const updateSupplier = async (id: string, updates: Partial<Supplier>) => {
    let updatedItem: Supplier | undefined;
    setSuppliers((prev) =>
      prev.map((s) => {
        if (s.id === id) {
          updatedItem = { ...s, ...updates };
          return updatedItem;
        }
        return s;
      })
    );
    if (updatedItem) {
      await persistUpsert('stock_suppliers', updatedItem as unknown as Record<string, unknown>);
    }
  };

  const deleteSupplier = async (id: string) => {
    setSuppliers((prev) => prev.filter((s) => s.id !== id));
    await persistDelete('stock_suppliers', id);
  };

  const recordStockMovement = async (input: {
    product_id: string;
    movement_type: MovementType;
    quantity: number;
    unit_price: number;
    party_name: string;
    reference_no: string;
    note: string;
    movement_date?: string;
  }): Promise<StockMovement> => {
    if (!business) throw new Error('No active business');
    const product = products.find((p) => p.id === input.product_id);
    if (!product) throw new Error('Product not found');

    const delta =
      input.movement_type === 'in'
        ? Math.abs(input.quantity)
        : input.movement_type === 'out'
        ? -Math.abs(input.quantity)
        : input.quantity; // adjustment can be + or -

    const nextStock = Number((product.current_stock + delta).toFixed(2));
    if (input.movement_type === 'out' && nextStock < 0) {
      throw new Error(`Insufficient stock for ${product.name}. Available: ${product.current_stock} ${product.unit}`);
    }

    const now = new Date().toISOString();
    const movement: StockMovement = {
      id: crypto.randomUUID(),
      business_id: business.id,
      product_id: input.product_id,
      movement_type: input.movement_type,
      quantity: input.movement_type === 'adjustment' ? input.quantity : Math.abs(input.quantity),
      unit_price: input.unit_price,
      total_value: Math.abs(input.quantity) * input.unit_price,
      party_name: input.party_name,
      reference_no: input.reference_no,
      note: input.note,
      movement_date: input.movement_date || now,
      created_at: now,
    };

    const updatedProduct: Product = {
      ...product,
      current_stock: Math.max(0, nextStock),
      purchase_price:
        input.movement_type === 'in' && input.unit_price > 0 ? input.unit_price : product.purchase_price,
    };

    setProducts((prev) => prev.map((p) => (p.id === product.id ? updatedProduct : p)));
    setMovements((prev) => [movement, ...prev]);

    await persistUpsert('stock_products', updatedProduct as unknown as Record<string, unknown>);
    await persistUpsert('stock_movements', movement as unknown as Record<string, unknown>);
    return movement;
  };

  const updateBusinessSettings = async (updates: Partial<Business>) => {
    if (!business) return;
    const nextBusiness = { ...business, ...updates };
    setBusiness(nextBusiness);
    await persistUpsert('stock_businesses', nextBusiness as unknown as Record<string, unknown>);
  };

  const restoreFromBackup = async (snapshot: FullBackupSnapshot) => {
    if (!snapshot?.business || !Array.isArray(snapshot.products)) {
      throw new Error('Invalid StyleInn Stock backup file.');
    }
    const targetBizId = business?.id || snapshot.business.id;
    const restoredBiz: Business = {
      ...snapshot.business,
      id: targetBizId,
      owner_user_id: business?.owner_user_id ?? snapshot.business.owner_user_id,
    };
    const restoredSuppliers = (snapshot.suppliers || []).map((s) => ({ ...s, business_id: targetBizId }));
    const restoredProducts = (snapshot.products || []).map((p) => ({ ...p, business_id: targetBizId }));
    const restoredMovements = (snapshot.stock_movements || []).map((m) => ({
      ...m,
      business_id: targetBizId,
    }));

    setBusiness(restoredBiz);
    setSuppliers(restoredSuppliers);
    setProducts(restoredProducts);
    setMovements(restoredMovements);

    if (!isDemo && supabase && navigator.onLine) {
      await supabase.from('stock_businesses').upsert(restoredBiz);
      if (restoredSuppliers.length) await supabase.from('stock_suppliers').upsert(restoredSuppliers);
      if (restoredProducts.length) await supabase.from('stock_products').upsert(restoredProducts);
      if (restoredMovements.length) await supabase.from('stock_movements').upsert(restoredMovements);
    }
  };

  const reloadTenantData = async () => {
    if (isDemo) {
      hydrateDemo();
    } else if (user) {
      await loadSupabaseTenant(user);
    }
  };

  return (
    <AppContext.Provider
      value={{
        user,
        isLoading,
        isDemo,
        isSuperAdmin,
        appMode,
        business,
        suppliers,
        products,
        movements,
        isOnline,
        pendingSyncCount: pendingCount,
        isSyncing,
        enterDemoMode,
        exitDemoMode,
        resetDemoData,
        signOut,
        switchToStorekeeper,
        unlockOwnerMode,
        addProduct,
        updateProduct,
        deleteProduct,
        addSupplier,
        updateSupplier,
        deleteSupplier,
        recordStockMovement,
        updateBusinessSettings,
        restoreFromBackup,
        reloadTenantData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
