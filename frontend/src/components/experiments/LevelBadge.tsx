import { Badge } from '@/components/ui/badge'

const LEVEL_LABELS: Record<string, string> = {
  L1: 'L1 原理可视化',
  L2: 'L2 可执行模拟',
  L3: 'L3 方法实现验证',
  L4: 'L4 论文结果复现',
}

const LEVEL_STYLES: Record<string, string> = {
  L1: 'border-slate-500/30 bg-slate-500/10 text-slate-600 dark:text-slate-400',
  L2: 'border-sky-500/30 bg-sky-500/10 text-sky-600 dark:text-sky-400',
  L3: 'border-violet-500/30 bg-violet-500/10 text-violet-600 dark:text-violet-400',
  L4: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
}

/** 真实性等级徽章。 */
export function LevelBadge({ level, className }: { level?: string | null; className?: string }) {
  if (!level) return null
  return (
    <Badge variant="outline" className={`${LEVEL_STYLES[level] ?? ''} ${className ?? ''}`}>
      {LEVEL_LABELS[level] ?? level}
    </Badge>
  )
}
