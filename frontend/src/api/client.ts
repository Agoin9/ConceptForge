import type { ApiResponse } from '@/types'

export const BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? '/api'

/** API 业务错误（后端统一响应中的非 200 code） */
export class ApiError extends Error {
  readonly code: number

  constructor(code: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.code = code
  }
}

/**
 * 通用请求封装：拼接 baseURL、解析后端统一响应格式。
 * 成功（code === 200）时直接返回 data；失败时抛出 ApiError。
 */
export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const { headers, ...rest } = options

  let res: Response
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      ...rest,
      headers: { 'Content-Type': 'application/json', ...headers },
    })
  } catch {
    throw new ApiError(0, '无法连接到后端服务，请确认后端已启动')
  }

  let body: ApiResponse<T>
  try {
    body = (await res.json()) as ApiResponse<T>
  } catch {
    throw new ApiError(res.status || 500, `请求失败（HTTP ${res.status}）`)
  }

  if (body.code !== 200) {
    throw new ApiError(
      body.code || res.status || 500,
      body.message || `请求失败（HTTP ${res.status}）`,
    )
  }
  return body.data as T
}
