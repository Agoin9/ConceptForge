import {
  ArrowRight,
  FileText,
  FlaskConical,
  FolderKanban,
  GraduationCap,
  Plus,
  type LucideIcon,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'

import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { ProjectCard } from '@/components/common/ProjectCard'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useProjects } from '@/hooks/useProjects'

const placeholderStats: { label: string; icon: LucideIcon }[] = [
  { label: '论文文档', icon: FileText },
  { label: '交互实验', icon: FlaskConical },
  { label: '学习测验', icon: GraduationCap },
]

export default function HomePage() {
  const navigate = useNavigate()
  const { projects, loading, error, refresh } = useProjects()

  const recentProjects = projects.slice(0, 3)

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight">欢迎使用 ConceptForge</h1>
          <p className="text-sm text-muted-foreground">
            智能学术论文交互式实验生成平台 —— 上传论文、抽取概念、生成交互式实验与测验
          </p>
        </div>
        <Button onClick={() => navigate('/projects')}>
          <Plus className="h-4 w-4" />
          新建项目
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">项目总数</CardTitle>
            <FolderKanban className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-7 w-12" />
            ) : (
              <div className="text-2xl font-bold">{error ? '—' : projects.length}</div>
            )}
          </CardContent>
        </Card>
        {placeholderStats.map((stat) => (
          <Card key={stat.label}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {stat.label}
              </CardTitle>
              <stat.icon className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-muted-foreground/60">—</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">最近项目</h2>
          <Link
            to="/projects"
            className="flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            查看全部
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <Card key={index}>
                <CardHeader className="space-y-2">
                  <Skeleton className="h-5 w-2/3" />
                  <Skeleton className="h-4 w-1/3" />
                </CardHeader>
                <CardContent className="space-y-2">
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-1/2" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={refresh} />
        ) : recentProjects.length === 0 ? (
          <EmptyState
            icon={FolderKanban}
            title="还没有项目"
            description="创建第一个项目，开始上传论文、抽取概念、生成交互式实验"
            action={
              <Button onClick={() => navigate('/projects')}>
                <Plus className="h-4 w-4" />
                新建项目
              </Button>
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {recentProjects.map((project) => (
              <ProjectCard key={project.id} project={project} />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
