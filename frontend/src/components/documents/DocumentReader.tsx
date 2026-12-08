import { FileText, Pencil } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { EmptyState } from '@/components/common/EmptyState'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import type { DocumentSection } from '@/types'

const SECTION_TYPE_LABELS: Record<string, string> = {
  abstract: '摘要',
  introduction: '引言',
  related: '相关工作',
  methods: '研究方法',
  experiments: '实验',
  results: '结果',
  discussion: '讨论',
  conclusion: '结论',
  references: '参考文献',
  other: '其他',
  text: '全文',
}

interface DocumentReaderProps {
  sections: DocumentSection[]
  onEditSection?: (section: DocumentSection) => void
  onSectionContextMenu?: (section: DocumentSection, position: { x: number; y: number }) => void
}

/** 论文阅读器：左侧章节目录（右键菜单）+ 右侧内容（悬浮编辑按钮）。 */
export function DocumentReader({
  sections,
  onEditSection,
  onSectionContextMenu,
}: DocumentReaderProps) {
  const [activeId, setActiveId] = useState<number | null>(sections[0]?.id ?? null)
  const contentRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setActiveId(sections[0]?.id ?? null)
  }, [sections])

  const active = sections.find((section) => section.id === activeId) ?? null

  const handleSelect = (sectionId: number) => {
    setActiveId(sectionId)
    contentRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  if (sections.length === 0) {
    return (
      <EmptyState
        icon={FileText}
        title="未解析出章节"
        description="文档已成功解析，但未能识别出章节结构"
      />
    )
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
      <aside className="rounded-xl border bg-card p-3 lg:max-h-[calc(100vh-18rem)] lg:overflow-y-auto">
        <p className="px-2 pb-2 text-xs font-medium text-muted-foreground">
          章节目录（{sections.length}）· 右键可编辑/拆分/合并
        </p>
        <nav className="space-y-1">
          {sections.map((section) => (
            <button
              key={section.id}
              onClick={() => handleSelect(section.id)}
              onContextMenu={(event) => {
                event.preventDefault()
                onSectionContextMenu?.(section, { x: event.clientX, y: event.clientY })
              }}
              className={cn(
                'w-full rounded-md px-3 py-2 text-left transition-colors',
                activeId === section.id
                  ? 'bg-accent text-accent-foreground'
                  : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
              )}
            >
              <span className="line-clamp-2 block text-sm font-medium">{section.title}</span>
              <span className={cn('text-xs', activeId === section.id ? 'opacity-80' : 'opacity-60')}>
                第 {section.page_num} 页
                {section.updated_by === 'manual' && ' · 已修订'}
              </span>
            </button>
          ))}
        </nav>
      </aside>

      <article
        ref={contentRef}
        className="min-w-0 scroll-mt-20 rounded-xl border bg-card p-6 lg:p-8"
      >
        {active && (
          <>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b pb-4">
              <h3 className="text-lg font-semibold">{active.title}</h3>
              <div className="flex items-center gap-2">
                <Badge variant="secondary">
                  {SECTION_TYPE_LABELS[active.section_type] ?? active.section_type}
                </Badge>
                <Badge variant="outline">第 {active.page_num} 页</Badge>
                {active.updated_by === 'manual' && (
                  <Badge
                    variant="outline"
                    className="border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400"
                  >
                    人工修订
                  </Badge>
                )}
                {/* 悬浮编辑按钮 */}
                <button
                  onClick={() => onEditSection?.(active)}
                  className="flex items-center gap-1 rounded-md border px-2 py-1 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
                  title="编辑本章节"
                >
                  <Pencil className="h-3 w-3" />
                  编辑
                </button>
              </div>
            </div>
            <div className="space-y-3">
              {active.content
                .split('\n')
                .filter((line) => line.trim())
                .map((line, index) => (
                  <p key={index} className="whitespace-pre-wrap text-sm leading-7 text-foreground/90">
                    {line}
                  </p>
                ))}
            </div>
          </>
        )}
      </article>
    </div>
  )
}
