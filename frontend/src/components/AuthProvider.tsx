import { useEffect, ReactNode } from 'react'
import { useAuthStore } from '../store/authStore'

interface AuthProviderProps {
  children: ReactNode
}

/**
 * AuthProvider - Initializes authentication from URL parameters
 *
 * Expected URL format from Auth Module:
 * /dashboards?organization_id=abc&submodule_code=admin_panel&legal_entity_id=1&environment=development&access_token=JWT...
 *
 * On mount:
 * 1. Reads URL parameters
 * 2. Stores organization_id and other params in Zustand store
 * 3. Persists to localStorage for page refreshes
 */
export default function AuthProvider({ children }: AuthProviderProps) {
  const { initFromUrl, isInitialized, organizationId } = useAuthStore()

  useEffect(() => {
    // Initialize auth from URL params on first load
    initFromUrl()
  }, [initFromUrl])

  // Show loading while initializing
  if (!isInitialized) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Initializing...</p>
        </div>
      </div>
    )
  }

  // Show error if no organization_id
  if (!organizationId) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100">
        <div className="bg-white p-8 rounded-lg shadow-lg max-w-md text-center">
          <div className="text-red-500 text-5xl mb-4">!</div>
          <h1 className="text-xl font-bold text-gray-800 mb-2">
            Organization Required
          </h1>
          <p className="text-gray-600 mb-4">
            No organization ID found. Please access this application through the Auth Module.
          </p>
          <p className="text-sm text-gray-400">
            Expected URL format: ?organization_id=your_org_id
          </p>

          {/* DEV MODE: Quick org selector for testing */}
          {import.meta.env.DEV && <DevOrgSelector />}
        </div>
      </div>
    )
  }

  return <>{children}</>
}

/**
 * Development-only component for quickly testing with different org_ids
 */
function DevOrgSelector() {
  const { setAuthParams } = useAuthStore()

  const testOrgs = ['alpha', 'beta', 'gamma', 'abc', 'test_org']

  const handleSelect = (orgId: string) => {
    setAuthParams({
      organizationId: orgId,
      environment: 'development',
    })
    // Reload to apply changes
    window.location.reload()
  }

  return (
    <div className="mt-6 pt-6 border-t border-gray-200">
      <p className="text-sm text-orange-600 font-medium mb-3">
        Development Mode - Select Test Organization:
      </p>
      <div className="flex flex-wrap gap-2 justify-center">
        {testOrgs.map((org) => (
          <button
            key={org}
            onClick={() => handleSelect(org)}
            className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 text-sm"
          >
            {org}
          </button>
        ))}
      </div>
    </div>
  )
}
