export async function apiFetch(url: string, options: RequestInit = {}): Promise<Response> {
  const mergedOptions: RequestInit = {
    credentials: 'include',
    ...options,
    headers: {
      ...(options.body && !(options.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  };
  const res = await fetch(url, mergedOptions);
  if (res.status === 401) {
    window.dispatchEvent(new CustomEvent('rael:unauthorized'));
    throw new Error('Non authentifié');
  }
  return res;
}
