import {
  ArrowRight,
  FileText,
  FlaskConical,
  FolderKanban,
  GraduationCap,
  Network,
  Plus,
  Presentation,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  type LucideIcon,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'

import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { ProjectCard } from '@/components/common/ProjectCard'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useProjects } from '@/hooks/useProjects'

const values: { icon: LucideIcon; title: string; description: string }[] = [
  {
    icon: Sparkles,
    title: '论文 → 实验全链路',
    description: '上传论文自动解析章节、提取概念、生成可交互实验，端到端自动化',
  },
  {
    icon: ShieldCheck,
    title: '全链路可溯源',
    description: '所有 AI 提取内容逐字校验原文依据并标注页码，AI 推断与原文严格区分',
  },
  {
    icon: ScanSearch,
    title: '真实性四级评级',
    description: '验证中心实际执行测试用例，按结果评定 L1-L4 真实性等级，不空口评级',
  },
  {
    icon: Presentation,
    title: '安全沙箱执行',
    description: '实验计算在受限 Python 沙箱中运行：白名单语法、步数预算、10 秒超时',
  },
]

const modules: { icon: LucideIcon; title: string; description: string }[] = [
  { icon: FolderKanban, title: '项目管理', description: '科研项目管理，组织论文、实验与测验' },
  { icon: FileText, title: '论文解析', description: 'PDF 上传、章节自动拆分、目录阅读' },
  { icon: Network, title: '知识图谱', description: '概念提取与关系图谱，ECharts 交互探索' },
  { icon: ScanSearch, title: '可行性分析', description: '实验类型识别与可生成性评分' },
  { icon: FlaskConical, title: 'UES 实验引擎', description: '通用实验描述规范，四区域交互渲染' },
  { icon: ShieldCheck, title: '验证中心', description: '配置/计算/交互/溯源四类检查' },
  { icon: GraduationCap, title: '学习评测', description: '五题型自动出题、错因诊断、掌握度热力图' },
  { icon: Presentation, title: '组会讲解', description: '八段式讲解脚本、演示模式、一键导出' },
]

/** 首页：产品介绍 + 核心价值 + 功能模块 + 数据概览与最近项目。 */
export default function HomePage() {
  const navigate = useNavigate()
  const { projects, loading, error, refresh } = useProjects()
  const recentProjects = projects.slice(0, 3)

  return (
    <div className="space-y-10">
      {/* Hero：产品介绍 */}
      <section className="rounded-2xl border bg-linear-to-br from-primary/10 via-background to-background px-6 py-12 text-center md:px-12 md:py-16">
        <p className="mx-auto mb-4 inline-flex items-center gap-1.5 rounded-full border bg-background/80 px-3 py-1 text-xs font-medium text-primary">
          <Sparkles className="h-3 w-3" />
          学术论文 × 交互式实验
        </p>
        <h1 className="mx-auto max-w-3xl text-3xl font-bold tracking-tight md:text-5xl">
          ConceptForge
        </h1>
        <p className="mx-auto mt-3 max-w-2xl text-base leading-7 text-muted-foreground md:text-lg">
          智能学术论文交互式实验生成平台 —— 从一篇论文出发，自动解析、提取概念、
          生成可交互实验，并用验证中心评定真实性等级，让「读论文」变成「做实验」。
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Button size="lg" onClick={() => navigate('/projects')}>
            <Plus className="h-4 w-4" />
            新建项目
          </Button>
          <Button size="lg" variant="outline" onClick={() => navigate('/parse')}>
            <FileText className="h-4 w-4" />
            上传论文
          </Button>
          <Button size="lg" variant="outline" onClick={() => navigate('/generate')}>
            <Sparkles className="h-4 w-4" />
            生成实验
          </Button>
          <Link
            to="/projects"
            className="inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            浏览已有项目
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </section>

      {/* 快捷入口 */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { to: '/library', label: '论文知识库', description: '检索全部论文与概念', icon: ScanSearch },
          { to: '/graph', label: '研究知识图谱', description: '跨项目概念网络', icon: Network },
          { to: '/records', label: '实验记录', description: '全部运行记录与回放', icon: FolderKanban },
          { to: '/report', label: '科研报告', description: '基于真实数据的可追溯报告', icon: Presentation },
        ].map((entry) => (
          <Link
            key={entry.to}
            to={entry.to}
            className="group flex items-center gap-3 rounded-xl border bg-card p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <entry.icon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium">{entry.label}</p>
              <p className="truncate text-xs text-muted-foreground">{entry.description}</p>
            </div>
          </Link>
        ))}
      </section>

      {/* 核心价值 */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {values.map((value) => (
          <Card key={value.title} className="transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
            <CardHeader>
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <value.icon className="h-5 w-5" />
              </div>
              <CardTitle className="text-base">{value.title}</CardTitle>
              <CardDescription className="leading-5">{value.description}</CardDescription>
            </CardHeader>
          </Card>
        ))}
      </section>

      {/* 功能模块 */}
      <section className="space-y-4">
        <div className="flex items-end justify-between">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">八大核心能力</h2>
            <p className="text-sm text-muted-foreground">覆盖论文研读到组会讲解的完整科研闭环</p>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {modules.map((module) => (
            <Card key={module.title} className="transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md">
              <CardHeader className="pb-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary/10 text-primary">
                  <module.icon className="h-4 w-4" />
                </div>
                <CardTitle className="text-sm">{module.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-xs leading-5">{module.description}</CardDescription>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* 数据概览 */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
        {[
          { label: '论文文档', icon: FileText },
          { label: '交互实验', icon: FlaskConical },
          { label: '学习测验', icon: GraduationCap },
        ].map((stat) => (
          <Card key={stat.label}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">{stat.label}</CardTitle>
              <stat.icon className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-muted-foreground/60">—</div>
            </CardContent>
          </Card>
        ))}
      </section>

      {/* 最近项目 */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold tracking-tight">最近项目</h2>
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
