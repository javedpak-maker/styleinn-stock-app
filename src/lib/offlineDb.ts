import Dexie, { Table } from 'dexie';
import { Business, Product, StockMovement, Supplier, SyncQueueItem } from '../types';

class StyleInnStockDB extends Dexie {
  businesses!: Table<Business, string>;
  suppliers!: Table<Supplier, string>;
  products!: Table<Product, string>;
  stock_movements!: Table<StockMovement, string>;
  sync_queue!: Table<SyncQueueItem, number>;

  constructor() {
    super('StyleInnStockOfflineDB');
    this.version(1).stores({
      businesses: 'id, owner_user_id',
      suppliers: 'id, business_id, name',
      products: 'id, business_id, sku, category, supplier_id',
      stock_movements: 'id, business_id, product_id, movement_type, movement_date',
      sync_queue: '++id, table, action, created_at',
    });
  }
}

export const offlineDb = new StyleInnStockDB();

export async function cacheTenantData(
  business: Business,
  suppliers: Supplier[],
  products: Product[],
  movements: StockMovement[]
) {
  await offlineDb.transaction(
    'rw',
    offlineDb.businesses,
    offlineDb.suppliers,
    offlineDb.products,
    offlineDb.stock_movements,
    async () => {
      await offlineDb.businesses.put(business);
      await offlineDb.suppliers.where('business_id').equals(business.id).delete();
      await offlineDb.products.where('business_id').equals(business.id).delete();
      await offlineDb.stock_movements.where('business_id').equals(business.id).delete();

      if (suppliers.length) await offlineDb.suppliers.bulkPut(suppliers);
      if (products.length) await offlineDb.products.bulkPut(products);
      if (movements.length) await offlineDb.stock_movements.bulkPut(movements);
    }
  );
}

export async function loadCachedTenantData(businessId: string) {
  const [business, suppliers, products, movements] = await Promise.all([
    offlineDb.businesses.get(businessId),
    offlineDb.suppliers.where('business_id').equals(businessId).toArray(),
    offlineDb.products.where('business_id').equals(businessId).toArray(),
    offlineDb.stock_movements.where('business_id').equals(businessId).toArray(),
  ]);
  return { business, suppliers, products, movements };
}

export async function enqueueSyncAction(item: Omit<SyncQueueItem, 'id' | 'created_at'>) {
  await offlineDb.sync_queue.add({
    ...item,
    created_at: new Date().toISOString(),
  });
}
