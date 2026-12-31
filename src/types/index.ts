export type ProductUnit = 'Pcs' | 'Box' | 'Kg' | 'Meter' | 'Litre' | 'Carton';

export type MovementType = 'in' | 'out' | 'adjustment';

export type AppMode = 'owner' | 'storekeeper';

export interface Business {
  id: string;
  owner_user_id: string | null;
  owner_email?: string;
  name: string;
  owner_name: string;
  phone: string;
  city?: string;
  address: string;
  logo_url?: string | null;
  owner_pin: string;
  is_active: boolean;
  created_at: string;
}

export interface Supplier {
  id: string;
  business_id: string;
  name: string;
  phone: string;
  city: string;
  opening_balance: number;
  created_at: string;
}

export interface Product {
  id: string;
  business_id: string;
  sku: string;
  name: string;
  category: string;
  unit: ProductUnit;
  purchase_price: number;
  sale_price: number;
  current_stock: number;
  min_stock_alert: number;
  supplier_id: string | null;
  created_at: string;
}

export interface StockMovement {
  id: string;
  business_id: string;
  product_id: string;
  movement_type: MovementType;
  quantity: number;
  unit_price: number;
  total_value: number;
  party_name: string;
  reference_no: string;
  note: string;
  movement_date: string;
  created_at: string;
}

export interface ChallanItem {
  productId: string;
  sku: string;
  name: string;
  unit: ProductUnit;
  quantity: number;
  unitPrice: number;
  totalValue: number;
  purchasePrice: number;
}

export interface DispatchChallan {
  referenceNo: string;
  date: string;
  partyName: string;
  note: string;
  movementType: MovementType;
  items: ChallanItem[];
  grandTotal: number;
  estimatedProfit: number;
}

export interface SyncQueueItem {
  id?: number;
  table: 'stock_products' | 'stock_suppliers' | 'stock_movements' | 'stock_businesses';
  action: 'upsert' | 'delete';
  payload: Record<string, unknown>;
  created_at: string;
}

export interface FullBackupSnapshot {
  version: string;
  exported_at: string;
  app: 'StyleInn Stock';
  business: Business;
  suppliers: Supplier[];
  products: Product[];
  stock_movements: StockMovement[];
}
