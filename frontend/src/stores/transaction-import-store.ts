import { create } from 'zustand';

export type TransactionImportStatus = 'idle' | 'importing' | 'complete' | 'error';

type TransactionImportStore = {
  status: TransactionImportStatus;
  imported: number;
  total: number;
  start: () => void;
  setTotal: (total: number) => void;
  setProgress: (imported: number) => void;
  complete: () => void;
  fail: () => void;
  dismiss: () => void;
};

export const useTransactionImportStore = create<TransactionImportStore>((set) => ({
  status: 'idle',
  imported: 0,
  total: 0,
  start: () => set({ status: 'importing', imported: 0, total: 0 }),
  setTotal: (total) => set({ total }),
  setProgress: (imported) => set({ imported }),
  complete: () => set((state) => ({
    status: 'complete',
    imported: state.total,
  })),
  fail: () => set({ status: 'error' }),
  dismiss: () => set({ status: 'idle', imported: 0, total: 0 }),
}));
