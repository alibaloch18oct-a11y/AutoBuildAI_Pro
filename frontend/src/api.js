const RAW_API_URL = import.meta.env.VITE_API_URL || "";

export const API_URL = RAW_API_URL.replace(/\/$/, "");

export function apiPath(path) {
  const cleanPath = path.startsWith("/") ? path : "/" + path;

  // If VITE_API_URL exists, use it.
  // If empty, use Vercel proxy: /api/...
  return API_URL ? API_URL + cleanPath : cleanPath;
}

async function parseResponse(response) {
  let data = null;

  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const message =
      data?.details ||
      data?.error ||
      data?.message ||
      `Request failed with status ${response.status}`;

    throw new Error(message);
  }

  return data;
}

export async function apiGet(path) {
  const response = await fetch(apiPath(path));
  return parseResponse(response);
}

export async function apiPost(path, body) {
  const response = await fetch(apiPath(path), {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body || {})
  });

  return parseResponse(response);
}

export async function apiDelete(path) {
  const response = await fetch(apiPath(path), {
    method: "DELETE"
  });

  return parseResponse(response);
}

export function apiDownloadUrl(path) {
  return apiPath(path);
}