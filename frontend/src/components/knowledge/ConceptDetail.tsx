import { Pencil, Quote } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { Concept, ConceptRelation } from '@/types'
import { CONCEPT_CATEGORY_LABELS, RELATION_TYPE_LABELS } from './KnowledgeGraph'

interface ConceptDetailProps {
  concept: Concept
  relations: ConceptRelation[]
  onEdit?: (concept: Concept) => void
  onEditRelation?: (relation: ConceptRelation) => void
  onDeleteRelation?: (relation: ConceptRelation) => void
}

/** 概念详情面板：定义、原文依据、来源标记与关联关系（含编辑入口）。 */
export function ConceptDetail({
  concept,
  relations,
  onEdit,
  onEditRelation,
  onDeleteRelation,
}: ConceptDetailProps) {
  const related = relations.filter(
    (rel) => rel.source_concept_id === concept.id || rel.target_concept_id === concept.id,
  )
  const isFormula = concept.concept_type === 'formula'

  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="border-primary/30 bg-primary/10 text-primary">
            {CONCEPT_CATEGORY_LABELS[concept.concept_type] ?? concept.concept_type}
          </Badge>
          {/* 来源标记：AI 提取 / 人工修订 */}
          <Badge
            variant="outline"
            className={
              concept.source_type === 'manual'
                ? 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400'
                : 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-400'
            }
          >
            {concept.source_type === 'manual' ? '人工修订' : 'AI 提取'}
          </Badge>
        </div>
        <h3 className="text-base font-semibold leading-snug">{concept.name}</h3>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2 text-xs"
            onClick={() => onEdit?.(concept)}
          >
            <Pencil className="h-3 w-3" />
            {isFormula ? '修正公式' : '编辑'}
          </Button>
        </div>
      </div>

      <div className="space-y-1.5">
        <p className="text-xs font-medium text-muted-foreground">定义</p>
        <p className="text-sm leading-6">{concept.definition ?? '暂无定义'}</p>
      </div>

      <div className="space-y-1.5">
        <p className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
          <Quote className="h-3 w-3" />
          原文依据
        </p>
        <blockquote className="border-l-2 border-primary/40 bg-muted/50 px-3 py-2 text-sm leading-6 text-foreground/90">
          {concept.source_quote}
        </blockquote>
      </div>

      <div className="space-y-1.5">
        <p className="text-xs font-medium text-muted-foreground">来源</p>
        <p className="text-sm">
          第 {concept.page_num} 页
          {concept.source_section_title ? ` · ${concept.source_section_title}` : ''}
        </p>
      </div>

      {related.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-muted-foreground">关联概念（点 ✎ 改类型 / ✕ 删除）</p>
          <ul className="space-y-1.5">
            {related.slice(0, 10).map((rel) => {
              const outgoing = rel.source_concept_id === concept.id
              return (
                <li key={rel.id} className="flex items-center gap-1.5 text-sm">
                  <Badge variant="secondary" className="shrink-0">
                    {RELATION_TYPE_LABELS[rel.relation_type] ?? rel.relation_type}
                  </Badge>
                  <span className="min-w-0 flex-1 truncate text-muted-foreground">
                    {outgoing ? `→ ${rel.target_name}` : `← ${rel.source_name}`}
                  </span>
                  <button
                    onClick={() => onEditRelation?.(rel)}
                    className="shrink-0 text-xs text-muted-foreground transition-colors hover:text-primary"
                    title="修改关系类型"
                  >
                    ✎
                  </button>
                  <button
                    onClick={() => onDeleteRelation?.(rel)}
                    className="shrink-0 text-xs text-muted-foreground transition-colors hover:text-destructive"
                    title="删除关系"
                  >
                    ✕
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}
