import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { analyticsKeys } from '@/features/analytics/api';

export interface Goal {
  id: string;
  name: string;
  type: 'PAGEVIEW' | 'EVENT';
  pathPattern: string | null;
  eventName: string | null;
}

export type GoalBody = { name: string; type?: 'PAGEVIEW' | 'EVENT'; pathPattern?: string; eventName?: string };

const goalsKey = (websiteId: string) => ['goals', websiteId] as const;

export function useGoalDefinitions(websiteId: string | undefined) {
  return useQuery({
    queryKey: goalsKey(websiteId ?? ''),
    queryFn: () => apiFetch<Goal[]>(`/api/websites/${websiteId}/goals`),
    enabled: !!websiteId,
  });
}

function useInvalidate(websiteId: string) {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: goalsKey(websiteId) }),
      qc.invalidateQueries({ queryKey: analyticsKeys.all(websiteId) }),
    ]);
}

export function useCreateGoal(websiteId: string) {
  const invalidate = useInvalidate(websiteId);
  return useMutation({
    mutationFn: (body: GoalBody) => apiFetch<Goal>(`/api/websites/${websiteId}/goals`, { method: 'POST', body }),
    onSuccess: invalidate,
  });
}

export function useUpdateGoal(websiteId: string) {
  const invalidate = useInvalidate(websiteId);
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: GoalBody }) =>
      apiFetch<Goal>(`/api/websites/${websiteId}/goals/${id}`, { method: 'PATCH', body }),
    onSuccess: invalidate,
  });
}

export function useDeleteGoal(websiteId: string) {
  const invalidate = useInvalidate(websiteId);
  return useMutation({
    mutationFn: (id: string) => apiFetch(`/api/websites/${websiteId}/goals/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  });
}
