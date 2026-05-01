import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api, clearStoredToken, setStoredToken } from './api';

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: string;
  kycStatus: string;
}

interface AuthState {
  user: User | null;
  isLoading: boolean;
  setUser: (user: User | null) => void;
  setAccessToken: (token: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      isLoading: false,
      setUser: (user) => set({ user }),
      setAccessToken: async (token) => {
        await setStoredToken(token);
      },
      logout: async () => {
        await api.post('/api/v1/auth/logout').catch(() => {});
        await clearStoredToken();
        set({ user: null });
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
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ user: state.user }),
    },
  ),
);
