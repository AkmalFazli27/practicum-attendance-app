import { useCallback, useRef, useState } from 'react';

const MIN_DURASI_REFRESH_MS = 450;

/**
 * Hook pull-to-refresh ringan untuk ScrollView/FlatList.
 * Menjalankan callback sinkronisasi (mis. `retrySync`) dengan durasi indikator
 * minimal 450ms agar animasi refresh terasa halus dan tidak berkedip.
 */
export function usePullToRefresh(onRefreshAction: () => void | Promise<void>) {
  const [refreshing, setRefreshing] = useState(false);
  const sedangJalanRef = useRef(false);

  const onRefresh = useCallback(async () => {
    if (sedangJalanRef.current) return;
    sedangJalanRef.current = true;
    setRefreshing(true);
    const mulai = Date.now();
    try {
      await Promise.resolve(onRefreshAction());
    } finally {
      const sisa = Math.max(0, MIN_DURASI_REFRESH_MS - (Date.now() - mulai));
      if (sisa > 0) {
        await new Promise((resolve) => setTimeout(resolve, sisa));
      }
      sedangJalanRef.current = false;
      setRefreshing(false);
    }
  }, [onRefreshAction]);

  return { refreshing, onRefresh };
}
