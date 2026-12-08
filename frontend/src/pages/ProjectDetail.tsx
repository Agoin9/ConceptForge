import {
  FileText,
  FlaskConical,
  GitCompareArrows,
  GraduationCap,
  LayoutDashboard,
  Network,
  Presentation,
  type LucideIcon,
} from 'lucide-react'
import { NavLink, Outlet, useParams } from 'react-router-dom'

import { ErrorState } from '@/components/common/ErrorState'
import { PageHeader } from '@/components/common/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { useProject } from '@/hooks/useProject'
import { cn } from '@/lib/utils'
import { formatDate } from '@/utils/format'

const tabs: { to: string; label: string; icon: LucideIcon; end?: boolean }[] = [
  { to: '.', label: '概览', icon: LayoutDashboard, end: true },
  { to: 'documents', label: '论文文档', icon: FileText },
  { to: 'knowledge', label: '知识图谱', icon: Network },
  { to: 'experiments', label: '实验', icon: FlaskConical },
  { to: 'comparison', label: '对比实验', icon: GitCompareArrows },
  { to: 'quizzes', label: '测验', icon: GraduationCap },
  { to: 'present', label: '讲解', icon: Presentation },
]

/** 项目页签（相对路由，在项目各子页面间切换）。 */
function ProjectTabs() {
  return (
    <nav className="flex flex-wrap items-center gap-1 border-b">
      {tabs.map((tab) => {
        const Icon = tab.icon
        return (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium transition-colors',
                isActive
                  ? 'border-primary text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )
            }
          >
            <Icon className="h-4 w-4" />
            {tab.label}
          </NavLink>
        )
      })}
    </nav>
  )
}

/** 项目详情外壳：加载项目数据，渲染页签与子页面。 */
export default function ProjectDetailPage() {
  const { projectId } = useParams()
  const id = Number(projectId)
  const { project, loading, error, refresh } = useProject(
    Number.isInteger(id) && id > 0 ? id : null,
  )

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="space-y-2">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-96" />
        </div>
        <div className="flex gap-2 border-b pb-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-8 w-24" />
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton key={index} className="h-20" />
          ))}
        </div>
      </div>
    )
  }

  if (!project) {
    return <ErrorState message={error ?? '项目不存在'} onRetry={refresh} />
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={project.name}
        description={`项目 #${project.id} · 创建于 ${formatDate(project.created_at)}`}
        action={<Badge variant="outline">{project.type}</Badge>}
      />
      <ProjectTabs />
      <Outlet context={{ project }} />
    </div>
  )
}
