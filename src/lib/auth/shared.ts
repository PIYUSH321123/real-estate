export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  process.env.API_BASE_URL ||
  process.env.NEXT_PUBLIC_APP_URL ||
  ""

export interface FetchOptions extends Omit<RequestInit, "body"> {
    body?: BodyInit | Record<string, unknown> | null
}

export async function apiFetch(endpoint: string, options: FetchOptions = {}) {
    const url = `${API_BASE_URL}${endpoint}`
    const headers = {
        "Content-Type": "application/json",
        ...(options.headers || {})
    }

    const serializedBody: BodyInit | null | undefined =
        options.body && typeof options.body === "object" && !(options.body instanceof FormData) && !(options.body instanceof URLSearchParams) && !(options.body instanceof Blob)
            ? JSON.stringify(options.body)
            : (options.body as BodyInit | null | undefined)

    const fetchOptions: RequestInit = {
        ...options,
        headers,
        body: serializedBody,
    }

    try {
        const response = await fetch(url, fetchOptions)
        return response
    } catch (error) {
        console.error(`API request failed for ${endpoint}:`, error)
        throw new Error("Failed to connect to the backend server. Please check your network.")
    }
}
