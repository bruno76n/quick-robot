// Typed client of Correcciones (docs/12 §8 › Correcciones, ronda 7).
import type { ApplyRecipeChangeInput, CorrectConsumptionInput, CorrectionResult, CorrectionView, RecalcInput, RecalcPreview, SplitPreview, SplitSupplyInput } from '@app/contract';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { request } from '../../lib/api';
import { keys } from '../../lib/queries';

const enc = encodeURIComponent;
export const correctionsApi = {
  list: () => request<{ items: CorrectionView[] }>('GET', '/corrections'),
  splitPreview: (supplyId: string) => request<SplitPreview>('GET', `/supplies/${enc(supplyId)}/split-preview`),
  split: (supplyId: string, input: Omit<SplitSupplyInput, 'dryRun'> & { dryRun?: boolean }) => request<CorrectionResult>('POST', `/supplies/${enc(supplyId)}/split`, input),
  consumption: (orderId: string, input: Omit<CorrectConsumptionInput, 'dryRun'> & { dryRun?: boolean }) => request<CorrectionResult>('POST', `/orders/${enc(orderId)}/consumption`, input),
  recipeChange: (productId: string, input: Omit<ApplyRecipeChangeInput, 'dryRun'> & { dryRun?: boolean }) => request<CorrectionResult>('POST', `/products/${enc(productId)}/recipe-change`, input),
  recalcPreview: (since?: string) => request<RecalcPreview>('GET', `/supplies/recalc-consumption${since ? `?since=${enc(since)}` : ''}`),
  recalc: (input: Omit<RecalcInput, 'dryRun'> & { dryRun?: boolean }) => request<RecalcPreview & { applied: boolean; correctionId: string | null }>('POST', '/supplies/recalc-consumption', input),
  undo: (id: string) => request<CorrectionView>('POST', `/corrections/${enc(id)}/undo`),
};

export const useCorrections = (enabled = true) => useQuery({ queryKey: [...keys.corrections, 'list'], queryFn: async () => (await correctionsApi.list()).data.items, enabled });

/** What every correction touches (docs/12 "Invalidan"): costs and stock reach orders, sales, reports and Inicio. */
export const CORRECTION_TOUCHES = ['corrections', 'supplies', 'orders', 'sales', 'reports', 'home', 'stock', 'purchases', 'products', 'collections', 'customers', 'search'] as const;

/** The «Recalcular lo gastado» preview (cheap): feeds the notice of Insumos and the dialog. */
export const useRecalcPreview = (since = '', enabled = true) => useQuery({ queryKey: [...keys.supplies, 'recalc-preview', since], queryFn: async () => (await correctionsApi.recalcPreview(since || undefined)).data, enabled, placeholderData: keepPreviousData });
