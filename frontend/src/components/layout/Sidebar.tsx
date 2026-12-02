import { FlaskConical, FolderKanban, LayoutDashboard } from 'lucide-react'
import { NavLink } from 'react-router-dom'

import { cn } from '@/lib/utils'

const navGroups = [
  {
    label: '平台',
    items: [{ to: '/', label: '首页', icon: LayoutDashboard, end: true }],
  },
  {
    label: '工作区',
    items: [{ to: '/projects', label: '项目', icon: FolderKanban, end: false }],
  },
]

/** 左侧边栏：品牌 + 路由导航（/projects 前缀匹配，项目子页面同样高亮）。 */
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

      <nav className="flex-1 space-y-6 overflow-y-auto p-4">
        {navGroups.map((group) => (
          <div key={group.label} className="space-y-1">
            <p className="px-3 pb-1.5 text-xs font-medium text-muted-foreground">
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
        <p className="text-xs text-muted-foreground">ConceptForge v0.1.0</p>
      </div>
    </aside>
  )
}
