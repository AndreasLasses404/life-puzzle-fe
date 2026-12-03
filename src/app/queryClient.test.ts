import { toast } from 'sonner'
import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/shared/api/apiError'
import { createQueryClient } from './queryClient'

vi.mock('sonner', () => ({ toast: { error: vi.fn() } }))

async function failMutation(error: Error, meta?: Record<string, unknown>) {
  await createQueryClient()
    .getMutationCache()
    .build(createQueryClient(), { mutationFn: () => Promise.reject(error), meta })
    .execute(undefined)
    .catch(() => undefined)
}

describe('queryClient mutation errors', () => {
  it('toasts non-401 errors', async () => {
    await failMutation(new ApiError({ status: 500 }))
    expect(toast.error).toHaveBeenCalledTimes(1)
  })

  it('does not toast 401 errors', async () => {
    vi.mocked(toast.error).mockClear()
    await failMutation(new ApiError({ status: 401 }))
    expect(toast.error).not.toHaveBeenCalled()
  })
})
