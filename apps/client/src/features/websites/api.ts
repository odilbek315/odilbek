import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';

export type Role = 'OWNER' | 'VIEWER';

export interface Website {
  id: string;
  name: string;
  domain: string;
  allowedDomains: string[];
  trackingId: string;
  timezone?: string;
  role: Role;
  createdAt: string;
  updatedAt: string;
}

export interface Member {
  userId: string;
  email: string;
  name: string;
  role: Role;
  createdAt: string;
}

export interface Snippet {
  trackingId: string;
  snippet: string;
}

export interface DashboardItem {
  website: { id: string; name: string; domain: string; role: Role };
  visitors24h: number;
  pageviews24h: number;
  activeVisitors: number;
}

export const keys = {
  websites: ['websites'] as const,
  website: (id: string) => ['websites', id] as const,
  snippet: (id: string) => ['websites', id, 'snippet'] as const,
  members: (id: string) => ['websites', id, 'members'] as const,
  dashboard: ['dashboard'] as const,
};

export function useWebsites() {
  return useQuery({ queryKey: keys.websites, queryFn: () => apiFetch<Website[]>('/api/websites') });
}

export function useWebsite(id: string | undefined) {
  return useQuery({
    queryKey: keys.website(id ?? ''),
    queryFn: () => apiFetch<Website>(`/api/websites/${id}`),
    enabled: !!id,
  });
}

export function useDashboard() {
  return useQuery({ queryKey: keys.dashboard, queryFn: () => apiFetch<DashboardItem[]>('/api/dashboard') });
}

export function useSnippet(id: string | undefined) {
  return useQuery({
    queryKey: keys.snippet(id ?? ''),
    queryFn: () => apiFetch<Snippet>(`/api/websites/${id}/snippet`),
    enabled: !!id,
  });
}

export function useMembers(id: string | undefined, enabled = true) {
  return useQuery({
    queryKey: keys.members(id ?? ''),
    queryFn: () => apiFetch<Member[]>(`/api/websites/${id}/members`),
    enabled: !!id && enabled,
  });
}

export interface WebsiteInput {
  name: string;
  domain: string;
  allowedDomains: string[];
}

export function useCreateWebsite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: WebsiteInput) => apiFetch<Website>('/api/websites', { method: 'POST', body: input }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.websites });
      void qc.invalidateQueries({ queryKey: keys.dashboard });
    },
  });
}

export function useUpdateWebsite(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Partial<WebsiteInput>) => apiFetch<Website>(`/api/websites/${id}`, { method: 'PATCH', body: input }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.websites });
      void qc.invalidateQueries({ queryKey: keys.dashboard });
    },
  });
}

export function useDeleteWebsite(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => apiFetch(`/api/websites/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.removeQueries({ queryKey: keys.website(id) });
      void qc.invalidateQueries({ queryKey: keys.websites });
      void qc.invalidateQueries({ queryKey: keys.dashboard });
    },
  });
}

export function useAddMember(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (email: string) => apiFetch<Member>(`/api/websites/${id}/members`, { method: 'POST', body: { email } }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: keys.members(id) }),
  });
}

export function useRemoveMember(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => apiFetch(`/api/websites/${id}/members/${userId}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.members(id) });
      void qc.invalidateQueries({ queryKey: keys.websites });
    },
  });
}
