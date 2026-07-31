import type { UserProfile } from '@orbe/shared-types';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, type PropsWithChildren } from 'react';
import { api, ApiRequestError } from '../lib/api';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ['me'],
    queryFn: () => api.get<UserProfile>('/users/me'),
    retry: (count, error) =>
      !(error instanceof ApiRequestError && error.status === 401) && count < 2,
    staleTime: 60_000,
  });

  return (
    <AuthContext.Provider
      value={{
        user: query.data ?? null,
        loading: query.isLoading,
        refresh: async () => {
          await query.refetch();
        },
        logout: async () => {
          await api.post('/auth/logout');
          queryClient.clear();
        },
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth deve estar dentro de AuthProvider.');
  return context;
}
