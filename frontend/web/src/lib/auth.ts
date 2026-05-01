import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { api } from './api';

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: string;
  kycStatus: string;
  subscriptionStatus: string;
}

interface AuthState {
  user: User | null;
  isLoading: boolean;
  setUser: (user: User | null) => void;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      isLoading: false,
      setUser: (user) => set({ user }),
      logout: async () => {
        await api.post('/api/v1/auth/logout').catch(() => {});
        set({ user: null });
        window.location.href = '/login';
      },
      refreshUser: async () => {
        set({ isLoading: true });
        try {
          const res = await api.get<{ user: User }>('/api/v1/users/me');
          set({ user: res.user });
        } catch {
          set({ user: null });
        } finally {
          set({ isLoading: false });
        }
      },
    }),
    {
      name: 'arthlogic-auth',
      partialize: (state) => ({ user: state.user }),
    },
  ),
);
