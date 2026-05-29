const isLocalhost =
  window.location.hostname === "localhost" ||
  window.location.hostname === "127.0.0.1";

const envApiUrl = import.meta.env.VITE_API_URL || "";

export const API_URL = (
  envApiUrl ||
  (isLocalhost ? "http://localhost:5000" : "")
).replace(/\/$/, "");

export function apiPath(path) {
  const cleanPath = path.startsWith("/") ? path : "/" + path;

  // Local laptop: http://localhost:5000/api/...
  // Vercel: /api/... through vercel.json proxy
  return API_URL ? API_URL + cleanPath : cleanPath;
}

async function parseResponse(response) {
  const text = await response.text();

  let data = null;

  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    throw new Error("API did not return JSON. Response was: " + text.slice(0, 250));
  }

  if (!response.ok) {
    throw new Error(
      data?.details ||
        data?.error ||
        data?.message ||
        `Request failed with status ${response.status}`
    );
  }

  return data;
}

export async function apiGet(path) {
  const url = apiPath(path);
  console.log("GET:", url);

  const response = await fetch(url);
  return parseResponse(response);
}

export async function apiPost(path, body) {
  const url = apiPath(path);
  console.log("POST:", url);

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body || {})
  });

  return parseResponse(response);
}

export async function apiDelete(path) {
  const url = apiPath(path);
  console.log("DELETE:", url);

  const response = await fetch(url, {
    method: "DELETE"
  });

  return parseResponse(response);
}

export function apiDownloadUrl(path) {
  return apiPath(path);
}