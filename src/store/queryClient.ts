import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import { QueryClient } from '@tanstack/react-query';

import { mmkvStorageAdapter } from './mmkv';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 2 * 60 * 1000,
      gcTime: 24 * 60 * 60 * 1000,
      retry: 2,
      refetchOnReconnect: true,
    },
  },
});

export const queryPersister = createSyncStoragePersister({
  storage: mmkvStorageAdapter,
  key: 'sport-hub-query-cache',
});
