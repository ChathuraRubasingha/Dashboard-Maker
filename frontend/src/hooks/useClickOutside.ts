/**
 * useClickOutside Hook
 *
 * Detect clicks outside of an element
 */

import { useEffect, useRef, useCallback } from 'react'

/**
 * Hook to detect clicks outside of an element
 */
export function useClickOutside<T extends HTMLElement>(
  callback: () => void
): React.RefObject<T | null> {
  const ref = useRef<T | null>(null)

  const handleClick = useCallback(
    (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        callback()
      }
    },
    [callback]
  )

  useEffect(() => {
    document.addEventListener('mousedown', handleClick)
    return () => {
      document.removeEventListener('mousedown', handleClick)
    }
  }, [handleClick])

  return ref
}

export default useClickOutside
