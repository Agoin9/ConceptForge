import {
  ClipboardList,
  FileText,
  FlaskConical,
  FolderKanban,
  GitCompareArrows,
  HelpCircle,
  LayoutDashboard,
  Library,
  Lightbulb,
  Link2,
  Network,
  ScanText,
  Settings,
  Sparkles,
} from 'lucide-react'
import { NavLink } from 'react-router-dom'

import { cn } from '@/lib/utils'

const navGroups = [
  {
    label: '总览',
    items: [{ to: '/', label: '工作台', icon: LayoutDashboard, end: true }],
  },
  {
    label: '项目管理',
    items: [
      { to: '/projects', label: '我的项目', icon: FolderKanban, end: false },
      { to: '/library', label: '论文知识库', icon: Library, end: false },
    ],
  },
  {
    label: '论文理解',
    items: [
      { to: '/parse', label: 'AI 论文解析', icon: ScanText, end: false },
      { to: '/graph', label: '研究知识图谱', icon: Network, end: false },
    ],
  },
  {
    label: '实验中心',
    items: [
      { to: '/generate', label: '实验生成', icon: Sparkles, end: false },
      { to: '/records', label: '实验记录', icon: ClipboardList, end: false },
      { to: '/compare', label: '实验对比分析', icon: GitCompareArrows, end: false },
    ],
  },
  {
    label: '科研助手',
    items: [
      { to: '/insights', label: 'AI 创新点探索', icon: Lightbulb, end: false },
      { to: '/recommend', label: '文献关联推荐', icon: Link2, end: false },
      { to: '/report', label: '科研报告', icon: FileText, end: false },
    ],
  },
  {
    label: '系统',
    items: [
      { to: '/settings', label: '系统设置', icon: Settings, end: false },
      { to: '/help', label: '使用帮助', icon: HelpCircle, end: false },
    ],
  },
]

/** 左侧边栏：六组导航（总览 / 项目管理 / 论文理解 / 实验中心 / 科研助手 / 系统）。 */
export function Sidebar() {
  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r bg-sidebar text-sidebar-foreground">
      <div className="flex h-14 items-center gap-2.5 border-b px-5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <FlaskConical className="h-5 w-5" />
        </div>
        <div className="min-w-0 leading-tight">
          <p className="truncate text-sm font-semibold">ConceptForge</p>
          <p className="truncate text-xs text-muted-foreground">智能科研实验平台</p>
        </div>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto p-4">
        {navGroups.map((group) => (
          <div key={group.label} className="space-y-1">
            <p className="px-3 pb-1 text-xs font-medium text-muted-foreground">
              {group.label}
            </p>
            {group.items.map((item) => {
              const Icon = item.icon
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                    )
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {item.label}
                </NavLink>
              )
            })}
          </div>
        ))}
      </nav>

      <div className="border-t p-4">
        <p className="text-xs text-muted-foreground">ConceptForge v0.2.0</p>
      </div>
    </aside>
  )
}
