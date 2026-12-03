import type { ApiResponse, IngestionResult } from './types';

const BASE = import.meta.env.VITE_API_BASE_URL ?? '';

export async function ingestPaper(arxivId: string): Promise<IngestionResult> {
  const res = await fetch(`${BASE}/api/ingest?arxivId=${encodeURIComponent(arxivId)}`, {
    method: 'POST',
    signal: AbortSignal.timeout(240000),
  });
  const body = await res.text();
  let json: ApiResponse<IngestionResult>;
  try {
    json = JSON.parse(body) as ApiResponse<IngestionResult>;
  } catch {
    throw new Error(`The API returned an invalid response (HTTP ${res.status}).`);
  }
  if (!res.ok) throw new Error(json.error || `Ingestion failed (HTTP ${res.status}).`);
  if (json.error) throw new Error(json.error);
  if (!json.data) throw new Error('Empty response');
  return json.data;
}

export function getWsUrl(): string {
  const base = import.meta.env.VITE_API_BASE_URL ?? '';
  if (base) {
    return base.replace(/\/+$/, '').replace(/^https?/, (p: string) => (p === 'https' ? 'wss' : 'ws')) + '/ws/chat';
  }
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${location.host}/ws/chat`;
}
