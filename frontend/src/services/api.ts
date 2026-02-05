import axios, { AxiosInstance } from 'axios'
import { useAuthStore } from '../store/authStore'

// Use env variable for production, fallback to proxy for development
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1'

// API Key - in production, this should come from environment variables
const API_KEY = import.meta.env.VITE_API_KEY || 'your-api-key-change-in-production'

// Create axios instance
const api: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    'X-API-Key': API_KEY,
  },
})

// ============================================================
// Request Interceptor: Add organization_id to all requests
// ============================================================
api.interceptors.request.use(
  (config) => {
    // Get current auth state from store
    const { organizationId, accessToken } = useAuthStore.getState()

    // Add organization_id header if available
    if (organizationId) {
      config.headers['X-Org-Id'] = organizationId
    }

    // Add access token if available (for future real auth)
    if (accessToken) {
      config.headers['Authorization'] = `Bearer ${accessToken}`
    }

    return config
  },
  (error) => {
    return Promise.reject(error)
  }
)

// ============================================================
// Response Interceptor: Handle auth errors
// ============================================================
api.interceptors.response.use(
  (response) => response,
  (error) => {
    // Handle 401 Unauthorized
    if (error.response?.status === 401) {
      console.error('Unauthorized - token may be invalid or expired')
      // Optionally: redirect to auth module
      // useAuthStore.getState().clear()
      // window.location.href = AUTH_MODULE_URL
    }

    // Handle 400 Bad Request - missing organization_id
    if (error.response?.status === 400) {
      const detail = error.response?.data?.detail || ''
      if (detail.includes('X-Org-Id')) {
        console.error('Missing organization_id in request')
      }
    }

    return Promise.reject(error)
  }
)

export default api

// Error helper
export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    return error.response?.data?.detail || error.message || 'An error occurred'
  }
  if (error instanceof Error) {
    return error.message
  }
  return 'An unknown error occurred'
}
