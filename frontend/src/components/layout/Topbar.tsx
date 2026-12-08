import { ChevronRight, Menu, Moon, Sun, User } from 'lucide-react'
import { Fragment } from 'react'
import { useLocation } from 'react-router-dom'

import { Button } from '@/components/ui/button'
import { useTheme } from '@/hooks/useTheme'

const SUB_LABELS: Record<string, string> = {
  documents: '论文文档',
  experiments: '实验',
  comparison: '对比实验',
  knowledge: '知识图谱',
  quizzes: '测验',
  present: '组会讲解',
  progress: '学习进度',
}

const TOP_LABELS: Record<string, string> = {
  library: '论文知识库',
  parse: 'AI 论文解析',
  graph: '研究知识图谱',
  generate: '实验生成',
  records: '实验记录',
  compare: '实验对比分析',
  insights: 'AI 创新点探索',
  recommend: '文献关联推荐',
  report: '科研报告',
  settings: '系统设置',
  help: '使用帮助',
}

/** 根据路径生成面包屑：首页 › 项目 › 项目 #1 › 论文文档 */
function buildBreadcrumb(pathname: string): string[] {
  const segments = pathname.split('/').filter(Boolean)
  if (segments.length === 0) return ['首页']
  const labels = ['首页']
  if (segments[0] === 'projects') {
    labels.push('项目')
    if (segments[1]) {
      labels.push(segments[2] ? `项目 #${segments[1]}` : '项目详情')
      if (segments[2] && SUB_LABELS[segments[2]]) labels.push(SUB_LABELS[segments[2]])
    }
  } else {
    labels.push(TOP_LABELS[segments[0]] ?? segments[0])
  }
  return labels
}

/** 顶部导航栏：移动端菜单 + 面包屑 + 深浅色切换 + 用户占位。 */
export function Topbar({ onMenuClick }: { onMenuClick?: () => void }) {
  const { theme, toggleTheme } = useTheme()
  const { pathname } = useLocation()
  const crumbs = buildBreadcrumb(pathname)

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b bg-background px-4 md:px-6">
      <div className="flex min-w-0 items-center gap-2">
        {onMenuClick && (
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={onMenuClick}
            aria-label="打开菜单"
          >
            <Menu className="h-4 w-4" />
          </Button>
        )}
        <nav aria-label="面包屑" className="flex min-w-0 items-center gap-1.5 text-sm">
        {crumbs.map((label, index) => (
          <Fragment key={`${label}-${index}`}>
            {index > 0 && (
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            )}
            <span
              className={
                index === crumbs.length - 1
                  ? 'font-medium text-foreground'
                  : 'text-muted-foreground'
              }
            >
              {label}
            </span>
          </Fragment>
        ))}
        </nav>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          onClick={toggleTheme}
          aria-label="切换主题"
          title={theme === 'dark' ? '切换为浅色模式' : '切换为深色模式'}
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </Button>
        <div
          className="flex h-8 w-8 items-center justify-center rounded-full bg-muted"
          title="当前用户（未登录）"
        >
          <User className="h-4 w-4 text-muted-foreground" />
        </div>
      </div>
    </header>
  )
}
