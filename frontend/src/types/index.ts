// 全局共享的 TypeScript 类型定义（业务实体与 API 响应）
// 约定：跨组件共享的类型在此定义，并从本文件统一导出。

/** 后端统一响应格式 */
export interface ApiResponse<T = unknown> {
  code: number
  message: string
  data: T | null
}

/** 项目 */
export interface Project {
  id: number
  user_id: number
  name: string
  type: string
  created_at: string
}

/** 项目分页列表 */
export interface ProjectListData {
  items: Project[]
  total: number
  page: number
  page_size: number
}
