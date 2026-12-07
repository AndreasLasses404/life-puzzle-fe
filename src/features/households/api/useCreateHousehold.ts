import { useMutation, useQueryClient } from '@tanstack/react-query'
import { unwrap } from '@/shared/api/apiError'
import { useApi } from '@/shared/api/useApi'
import { householdKeys } from './householdKeys'

export function useCreateHousehold() {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (body: { name: string; currency: string }) =>
      unwrap(await api.POST('/api/households', { body })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: householdKeys.all }),
    meta: { silent: true },
  })
}
