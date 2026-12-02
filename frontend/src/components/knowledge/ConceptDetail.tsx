import { Quote } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import type { Concept, ConceptRelation } from '@/types'
import { CONCEPT_CATEGORY_LABELS, RELATION_TYPE_LABELS } from './KnowledgeGraph'

interface ConceptDetailProps {
  concept: Concept
  relations: ConceptRelation[]
}

/** 概念详情面板：定义、原文依据、来源页码与关联关系。 */
export function ConceptDetail({ concept, relations }: ConceptDetailProps) {
  const related = relations.filter(
    (rel) => rel.source_concept_id === concept.id || rel.target_concept_id === concept.id,
  )

  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <Badge variant="outline" className="border-primary/30 bg-primary/10 text-primary">
          {CONCEPT_CATEGORY_LABELS[concept.concept_type] ?? concept.concept_type}
        </Badge>
        <h3 className="text-base font-semibold leading-snug">{concept.name}</h3>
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
          <p className="text-xs font-medium text-muted-foreground">关联概念</p>
          <ul className="space-y-1.5">
            {related.slice(0, 10).map((rel) => {
              const outgoing = rel.source_concept_id === concept.id
              return (
                <li key={rel.id} className="flex items-center gap-1.5 text-sm">
                  <Badge variant="secondary" className="shrink-0">
                    {RELATION_TYPE_LABELS[rel.relation_type] ?? rel.relation_type}
                  </Badge>
                  <span className="truncate text-muted-foreground">
                    {outgoing ? `→ ${rel.target_name}` : `← ${rel.source_name}`}
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}
