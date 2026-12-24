const TOKEN_KEY = 'likasys_token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token) => localStorage.setItem(TOKEN_KEY, token);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

/**
 * Ndihmësi i API-së: JSON + Authorization header + gabime të unifikuara.
 * Të gjitha rrugët janë relative → funksionojnë nga LAN, Tailscale dhe dev mode.
 */
export async function api(path, options = {}) {
  const headers = {
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers || {}),
  };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(path, { ...options, headers });
  } catch {
    throw new Error('Serveri nuk është i arritshëm. A është LIKAsys hapur në PC?');
  }

  let data = null;
  try {
    data = await res.json();
  } catch {
    /* përgjigje jo-JSON */
  }

  // Token i skaduar → kthehu te hyrja (jo gjatë vetë hyrjes/setup-it)
  if (res.status === 401 && token && !path.startsWith('/api/auth/')) {
    clearToken();
    if (!window.location.pathname.startsWith('/login')) {
      window.location.assign('/login');
    }
  }

  if (!res.ok) {
    const err = new Error(data?.error || `Gabim i panjohur (HTTP ${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}
