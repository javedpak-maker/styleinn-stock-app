import { useCallback, useEffect, useState } from 'react';
import { offlineDb } from '../lib/offlineDb';
import { supabase } from '../lib/supabase';

export function useOfflineSync(isDemo: boolean) {
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  const refreshPendingCount = useCallback(async () => {
    try {
      const count = await offlineDb.sync_queue.count();
      setPendingCount(count);
    } catch {
      setPendingCount(0);
    }
  }, []);

  const flushSyncQueue = useCallback(async () => {
    if (isDemo || !supabase || !navigator.onLine) return;
    setIsSyncing(true);
    try {
      const items = await offlineDb.sync_queue.orderBy('id').toArray();
      for (const item of items) {
        if (item.action === 'upsert') {
          const { error } = await supabase.from(item.table).upsert(item.payload);
          if (!error && item.id !== undefined) {
            await offlineDb.sync_queue.delete(item.id);
          }
        } else if (item.action === 'delete' && item.payload.id) {
          const { error } = await supabase.from(item.table).delete().eq('id', item.payload.id);
          if (!error && item.id !== undefined) {
            await offlineDb.sync_queue.delete(item.id);
          }
        }
      }
    } finally {
      setIsSyncing(false);
      await refreshPendingCount();
    }
  }, [isDemo, refreshPendingCount]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      void flushSyncQueue();
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    void refreshPendingCount();

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [flushSyncQueue, refreshPendingCount]);

  return { isOnline, pendingCount, isSyncing, flushSyncQueue, refreshPendingCount };
}
