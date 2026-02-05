import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface AuthParams {
  organizationId: string | null
  submoduleCode: string | null
  legalEntityId: string | null
  environment: string | null
  accessToken: string | null
}

interface AuthState extends AuthParams {
  // State
  isInitialized: boolean

  // Actions
  setAuthParams: (params: Partial<AuthParams>) => void
  initFromUrl: () => void
  clear: () => void
}

/**
 * Parse URL parameters and extract auth-related params
 */
function getAuthParamsFromUrl(): AuthParams {
  const params = new URLSearchParams(window.location.search)

  return {
    organizationId: params.get('organization_id'),
    submoduleCode: params.get('submodule_code'),
    legalEntityId: params.get('legal_entity_id'),
    environment: params.get('environment'),
    accessToken: params.get('access_token'),
  }
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      // Initial state
      organizationId: null,
      submoduleCode: null,
      legalEntityId: null,
      environment: null,
      accessToken: null,
      isInitialized: false,

      // Set auth params
      setAuthParams: (params) => {
        set((state) => ({
          ...state,
          ...params,
        }))
      },

      // Initialize from URL parameters
      initFromUrl: () => {
        const urlParams = getAuthParamsFromUrl()

        // Only update if URL has organization_id (meaning it's a redirect from Auth Module)
        if (urlParams.organizationId) {
          set({
            ...urlParams,
            isInitialized: true,
          })

          // Clean URL by removing auth params (optional - keeps URL clean)
          // const url = new URL(window.location.href)
          // url.searchParams.delete('organization_id')
          // url.searchParams.delete('access_token')
          // window.history.replaceState({}, '', url.pathname)
        } else {
          // No URL params, mark as initialized (will use persisted values)
          set({ isInitialized: true })
        }
      },

      // Clear auth state
      clear: () => {
        set({
          organizationId: null,
          submoduleCode: null,
          legalEntityId: null,
          environment: null,
          accessToken: null,
          isInitialized: false,
        })
        localStorage.removeItem('auth-storage')
      },
    }),
    {
      name: 'auth-storage',
      partialize: (state) => ({
        organizationId: state.organizationId,
        submoduleCode: state.submoduleCode,
        legalEntityId: state.legalEntityId,
        environment: state.environment,
        accessToken: state.accessToken,
      }),
    }
  )
)

/**
 * Hook to get current organization ID
 * Throws error if not available (use in components that require auth)
 */
export function useRequireOrganization(): string {
  const organizationId = useAuthStore((state) => state.organizationId)

  if (!organizationId) {
    throw new Error('Organization ID is required')
  }

  return organizationId
}

/**
 * Hook to check if user is authenticated (has organization_id)
 */
export function useIsAuthenticated(): boolean {
  const organizationId = useAuthStore((state) => state.organizationId)
  return !!organizationId
}
