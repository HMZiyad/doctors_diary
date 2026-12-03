export function getApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    return process.env.NEXT_PUBLIC_API_URL ?? '/api';
  }
  return process.env.API_URL ?? 'http://api:4000';
}

export interface ApiHealthResponse {
  status: string;
  service?: string;
  uptimeSec?: number;
  timestamp: string;
}

export async function fetchApiHealth(): Promise<ApiHealthResponse> {
  const base = getApiBaseUrl();
  const res = await fetch(`${base}/health`, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Health check returned ${res.status}`);
  }
  return (await res.json()) as ApiHealthResponse;
}
