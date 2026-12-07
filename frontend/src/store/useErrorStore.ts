import { create } from "zustand";

export interface ErrorNotice {
  id: number;
  source: string;
  title: string;
  message: string;
  key?: string;
}

interface ErrorState {
  notices: ErrorNotice[];
  push: (notice: Omit<ErrorNotice, "id">) => void;
  dismiss: (id: number) => void;
  clearKey: (key: string) => void;
  reset: () => void;
}

let nextId = 1;

export const useErrorStore = create<ErrorState>((set) => ({
  notices: [],
  push: (notice) =>
    set((state) => {
      const notices = state.notices.filter(
        (current) => !notice.key || current.key !== notice.key
      );
      notices.push({ ...notice, id: nextId++ });
      return { notices: notices.slice(-10) };
    }),
  dismiss: (id) =>
    set((state) => ({ notices: state.notices.filter((notice) => notice.id !== id) })),
  clearKey: (key) =>
    set((state) => ({ notices: state.notices.filter((notice) => notice.key !== key) })),
  reset: () => set({ notices: [] }),
}));

export function resetErrorsForTests() {
  useErrorStore.getState().reset();
}
