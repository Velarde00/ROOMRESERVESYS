import API_URL from "@/config/api.js";

export async function api(path, options = {}) {
  const { body, headers, responseType, ...requestOptions } = options;
  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
  const requestHeaders = { ...headers };

  if (body !== undefined && !isFormData && !requestHeaders["Content-Type"]) {
    requestHeaders["Content-Type"] = "application/json";
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...requestOptions,
    headers: requestHeaders,
    credentials: "include",
    body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
  });

  const data = await response.clone().json().catch(() => null);

  if (response.status === 401 && typeof window !== "undefined") {
    window.dispatchEvent(new Event("session-expired"));
  }

  if (!response.ok) {
    const error = new Error(data?.message || `Request failed (${response.status}).`);
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return responseType === "blob" ? response.blob() : data;
}

export default api;

export function apiErrorMessage(error) {
  if (error.status === 401) return "Your session has expired. Please sign in again.";
  if (error.status === 403) return "You do not have permission to do that.";
  if (error.status === 404) return "The requested record was not found.";
  if (error.status === 409) return "This request conflicts with the current server state. Please refresh and try again.";
  return error.data?.error || error.data?.message || error.message || "Something went wrong. Please try again.";
}
