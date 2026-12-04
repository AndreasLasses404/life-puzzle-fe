export interface ApiErrorInit {
  status: number
  errorCode?: string
  title?: string
  detail?: string
  fieldErrors?: Record<string, string[]>
}

export class ApiError extends Error {
  readonly status: number
  readonly errorCode?: string
  readonly title?: string
  readonly detail?: string
  readonly fieldErrors?: Record<string, string[]>

  constructor(init: ApiErrorInit) {
    super(init.detail ?? init.title ?? `Request failed with status ${init.status}`)
    this.name = 'ApiError'
    this.status = init.status
    this.errorCode = init.errorCode
    this.title = init.title
    this.detail = init.detail
    this.fieldErrors = init.fieldErrors
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const asString = (value: unknown): string | undefined =>
  typeof value === 'string' ? value : undefined

function asFieldErrors(value: unknown): Record<string, string[]> | undefined {
  if (!isRecord(value)) return undefined
  const result: Record<string, string[]> = {}
  for (const [key, messages] of Object.entries(value)) {
    if (Array.isArray(messages)) {
      result[key] = messages.filter((m): m is string => typeof m === 'string')
    }
  }
  return result
}

function toApiError(error: unknown, response: Response): ApiError {
  const body = isRecord(error) ? error : {}
  return new ApiError({
    status: typeof body.status === 'number' ? body.status : response.status,
    errorCode: asString(body.errorCode),
    title: asString(body.title),
    detail: asString(body.detail),
    fieldErrors: asFieldErrors(body.errors),
  })
}

export function unwrap<T>(result: { data?: T; error?: unknown; response: Response }): T {
  if (result.error !== undefined || !result.response.ok) {
    throw toApiError(result.error, result.response)
  }
  return result.data as T
}
