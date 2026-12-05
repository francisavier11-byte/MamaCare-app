import { executeFirestoreRequest } from './firebaseBackend';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export function apiGet<T>(path: string): Promise<T> {
  return executeFirestoreRequest<T>('GET', path);
}

export function apiPost<T>(path: string, body?: unknown): Promise<T> {
  return executeFirestoreRequest<T>('POST', path, body);
}

export function apiPut<T>(path: string, body?: unknown): Promise<T> {
  return executeFirestoreRequest<T>('PUT', path, body);
}

export function apiPatch<T>(path: string, body?: unknown): Promise<T> {
  return executeFirestoreRequest<T>('PATCH', path, body);
}

export function apiDelete<T>(path: string): Promise<T> {
  return executeFirestoreRequest<T>('DELETE', path);
}

export function apiUpload<T>(path: string, formData: FormData): Promise<T> {
  return executeFirestoreRequest<T>('UPLOAD', path, formData);
}

export function resolveApiUrl(path: string | null | undefined): string {
  if (!path) return '';
  return path;
}

export function formatUgx(amount: number | null | undefined): string {
  const val = Math.round(Number(amount || 0));
  return `UGX ${val.toLocaleString('en-UG')}`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-UG', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-UG', { dateStyle: 'medium' });
}
