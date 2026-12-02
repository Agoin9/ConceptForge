import { request } from './client'
import type { Project, ProjectListData } from '@/types'

// TODO: 用户体系接入后从登录态获取当前用户；
// 目前后端 users 表需先存在 id=1 的用户，否则创建会返回「用户不存在」
export const DEFAULT_USER_ID = 1

export interface ListProjectsParams {
  user_id?: number
  page?: number
  page_size?: number
}

/** 项目分页列表 */
export function listProjects(params: ListProjectsParams = {}): Promise<ProjectListData> {
  const query = new URLSearchParams()
  if (params.user_id) query.set('user_id', String(params.user_id))
  if (params.page) query.set('page', String(params.page))
  if (params.page_size) query.set('page_size', String(params.page_size))
  const qs = query.toString()
  return request<ProjectListData>(`/v1/projects${qs ? `?${qs}` : ''}`)
}

/** 项目详情 */
export function getProject(projectId: number): Promise<Project> {
  return request<Project>(`/v1/projects/${projectId}`)
}

export interface CreateProjectPayload {
  name: string
  type: string
  user_id: number
}

/** 创建项目 */
export function createProject(payload: CreateProjectPayload): Promise<Project> {
  return request<Project>('/v1/projects', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}
