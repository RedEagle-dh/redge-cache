const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3000";

async function fetchApi<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  const data = await res.json();

  if (!res.ok) {
    throw new Error(data.error || "Request failed");
  }

  return data;
}

// Auth API
export const auth = {
  register: (email: string, password: string) =>
    fetchApi<{ userId: string; email: string }>("/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),

  login: (email: string, password: string) =>
    fetchApi<{ userId: string; email: string }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),

  logout: () =>
    fetchApi<{ ok: boolean }>("/auth/logout", {
      method: "POST",
    }),

  me: () => fetchApi<{ userId: string; email: string }>("/auth/me"),
};

// Database API
export interface DatabaseInfo {
  id: string;
  name: string;
  redisHost: string;
  redisPort: number;
  redisPassword: string;
  redisDbIndex: number;
  connectionString: string;
  httpEndpoint: string;
  createdAt: string;
}

export const database = {
  info: () => fetchApi<DatabaseInfo>("/database/info"),
};

// Redis API
export const redis = {
  get: (key: string) => fetchApi<{ value: string | null }>(`/redis/get/${key}`),

  set: (key: string, value: string, ex?: number) =>
    fetchApi<{ ok: boolean }>(`/redis/set/${key}`, {
      method: "POST",
      body: JSON.stringify({ value, ex }),
    }),

  del: (key: string) =>
    fetchApi<{ ok: boolean }>(`/redis/del/${key}`, {
      method: "DELETE",
    }),

  incr: (key: string) =>
    fetchApi<{ value: number }>(`/redis/incr/${key}`, {
      method: "POST",
    }),

  expire: (key: string, seconds: number) =>
    fetchApi<{ ok: boolean }>(`/redis/expire/${key}`, {
      method: "POST",
      body: JSON.stringify({ seconds }),
    }),

  ttl: (key: string) => fetchApi<{ ttl: number }>(`/redis/ttl/${key}`),
};
