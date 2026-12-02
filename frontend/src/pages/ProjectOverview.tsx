import { ArrowRight, FileText, FlaskConical, GraduationCap, type LucideIcon } from 'lucide-react'
import { Link, useOutletContext } from 'react-router-dom'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import type { Project } from '@/types'
import { formatDate } from '@/utils/format'

const modules: { to: string; title: string; description: string; icon: LucideIcon }[] = [
  {
    to: 'documents',
    title: '论文文档',
    description: '上传论文，解析章节结构与关键内容',
    icon: FileText,
  },
  {
    to: 'experiments',
    title: '交互实验',
    description: '基于抽取的概念构建可交互实验',
    icon: FlaskConical,
  },
  {
    to: 'quizzes',
    title: '学习测验',
    description: '围绕核心概念生成测验题目',
    icon: GraduationCap,
  },
]

function InfoCard({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardContent className="pt-6">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="mt-1 text-lg font-semibold">{value}</p>
      </CardContent>
    </Card>
  )
}

/** 项目概览：基本信息 + 三大模块入口。 */
export default function ProjectOverviewPage() {
  const { project } = useOutletContext<{ project: Project }>()

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <InfoCard label="项目 ID" value={`#${project.id}`} />
        <InfoCard label="项目类型" value={project.type} />
        <InfoCard label="创建时间" value={formatDate(project.created_at)} />
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {modules.map((module) => {
          const Icon = module.icon
          return (
            <Link key={module.to} to={module.to} className="group block h-full">
              <Card className="h-full transition-shadow group-hover:shadow-md">
                <CardHeader>
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icon className="h-5 w-5" />
                  </div>
                  <CardTitle className="text-base">{module.title}</CardTitle>
                  <CardDescription>{module.description}</CardDescription>
                </CardHeader>
                <CardContent>
                  <span className="flex items-center gap-1 text-sm text-muted-foreground transition-colors group-hover:text-foreground">
                    进入模块
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </CardContent>
              </Card>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
