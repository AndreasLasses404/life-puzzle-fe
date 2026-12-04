import { MutationCache, QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ApiError } from '@/shared/api/apiError'
import { errorMessage } from '@/shared/i18n/errorMessages'

function isClientError(error: unknown): boolean {
  return error instanceof ApiError && error.status >= 400 && error.status < 500
}

export function createQueryClient({ queryRetry = 1 }: { queryRetry?: number } = {}): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: (failureCount, error) => !isClientError(error) && failureCount < queryRetry,
      },
    },
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) => {
        if (mutation.meta?.silent) return
        // A 401 signs the user out, so a toast would only add noise.
        if (error instanceof ApiError && error.status === 401) return
        toast.error(errorMessage(error))
      },
    }),
  })
}

export const queryClient = createQueryClient()
