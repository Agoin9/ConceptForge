import * as echarts from 'echarts'
import { Network, Search, Spline } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { EmptyState } from '@/components/common/EmptyState'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { Concept, ConceptRelation } from '@/types'

export const CONCEPT_CATEGORY_LABELS: Record<string, string> = {
  problem: '核心问题',
  concept: '关键概念',
  formula: '数学公式',
  algorithm: '算法步骤',
  parameter: '关键参数',
  io: '输入输出',
}

export const RELATION_TYPE_LABELS: Record<string, string> = {
  prerequisite: '前置知识',
  composition: '组成关系',
  step: '步骤关系',
  related: '相关关系',
}

const CATEGORY_COLORS: Record<string, string> = {
  problem: '#f59e0b',
  concept: '#3b82f6',
  formula: '#8b5cf6',
  algorithm: '#10b981',
  parameter: '#ef4444',
  io: '#06b6d4',
}

const RELATION_COLORS: Record<string, string> = {
  prerequisite: '#94a3b8',
  composition: '#60a5fa',
  step: '#34d399',
  related: '#a78bfa',
}

function buildOption(
  concepts: Concept[],
  relations: ConceptRelation[],
  searchText: string,
): echarts.EChartsOption {
  const query = searchText.trim().toLowerCase()
  const degree = new Map<number, number>()
  for (const rel of relations) {
    degree.set(rel.source_concept_id, (degree.get(rel.source_concept_id) ?? 0) + 1)
    degree.set(rel.target_concept_id, (degree.get(rel.target_concept_id) ?? 0) + 1)
  }

  const nodes = concepts.map((concept) => {
    const matched = query !== '' && concept.name.toLowerCase().includes(query)
    const nodeDegree = degree.get(concept.id) ?? 0
    return {
      id: String(concept.id),
      name: concept.name,
      category: concept.concept_type,
      symbolSize: 28 + Math.min(nodeDegree * 4, 24),
      definition: concept.definition ?? '',
      itemStyle: matched
        ? {
            borderColor: '#f97316',
            borderWidth: 3,
            shadowBlur: 12,
            shadowColor: 'rgba(249,115,22,0.45)',
          }
        : undefined,
    }
  })

  const links = relations.map((rel) => ({
    source: String(rel.source_concept_id),
    target: String(rel.target_concept_id),
    lineStyle: { color: RELATION_COLORS[rel.relation_type] ?? '#94a3b8' },
  }))

  return {
    tooltip: {
      confine: true,
      formatter: (params: unknown) => {
        const p = params as {
          dataType?: string
          data?: { name?: string; category?: string; definition?: string }
        }
        if (p.dataType !== 'node' || !p.data) return ''
        const category = p.data.category ?? 'concept'
        const label = CONCEPT_CATEGORY_LABELS[category] ?? category
        const definition = (p.data.definition ?? '').slice(0, 120)
        return `<b>${p.data.name ?? ''}</b><br/>${label}${
          definition ? `<br/>${definition}` : ''
        }`
      },
    },
    legend: {
      top: 8,
      left: 8,
      data: Object.keys(CATEGORY_COLORS),
      formatter: (name: string) => CONCEPT_CATEGORY_LABELS[name] ?? name,
      textStyle: { fontSize: 11 },
    },
    animationDuration: 400,
    series: [
      {
        type: 'graph',
        layout: 'force',
        roam: true,
        draggable: true,
        data: nodes,
        links,
        categories: Object.entries(CATEGORY_COLORS).map(([name, color]) => ({
          name,
          itemStyle: { color },
        })),
        label: {
          show: true,
          position: 'right',
          fontSize: 11,
          formatter: (params: unknown) => {
            const name = (params as { name?: string }).name ?? ''
            return name.length > 12 ? `${name.slice(0, 12)}…` : name
          },
        },
        lineStyle: { curveness: 0.15, width: 1.5, opacity: 0.7 },
        edgeSymbol: ['none', 'arrow'],
        edgeSymbolSize: 6,
        emphasis: { focus: 'adjacency', label: { show: true, fontSize: 12 } },
        force: { repulsion: 320, edgeLength: [60, 150], gravity: 0.08 },
      },
    ],
  } as echarts.EChartsOption
}

interface KnowledgeGraphProps {
  concepts: Concept[]
  relations: ConceptRelation[]
  onSelect: (concept: Concept | null) => void
  /** 右键节点 */
  onNodeContextMenu?: (concept: Concept, position: { x: number; y: number }) => void
  /** 右键空白处 */
  onBlankContextMenu?: (position: { x: number; y: number }) => void
  /** 连线模式选中两个节点后回调（创建关系） */
  onConnectPair?: (source: Concept, target: Concept) => void
}

/** ECharts 力导向关系图：拖拽、缩放、节点搜索、右键菜单与连线模式。 */
export function KnowledgeGraph({
  concepts,
  relations,
  onSelect,
  onNodeContextMenu,
  onBlankContextMenu,
  onConnectPair,
}: KnowledgeGraphProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<echarts.ECharts | null>(null)
  const [searchText, setSearchText] = useState('')
  const [connectMode, setConnectMode] = useState(false)
  const [pendingSource, setPendingSource] = useState<Concept | null>(null)
  const connectModeRef = useRef(false)
  const pendingRef = useRef<Concept | null>(null)
  connectModeRef.current = connectMode
  pendingRef.current = pendingSource

  const matches = useMemo(() => {
    const query = searchText.trim().toLowerCase()
    if (!query) return []
    return concepts
      .filter((concept) => concept.name.toLowerCase().includes(query))
      .slice(0, 10)
  }, [concepts, searchText])

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const chart = echarts.init(el)
    chartRef.current = chart
    const handleResize = () => chart.resize()
    window.addEventListener('resize', handleResize)
    return () => {
      window.removeEventListener('resize', handleResize)
      chart.dispose()
      chartRef.current = null
    }
  }, [])

  useEffect(() => {
    const chart = chartRef.current
    if (!chart) return
    chart.setOption(buildOption(concepts, relations, searchText), true)
    const handleClick = (params: unknown) => {
      const p = params as { dataType?: string; data?: { id?: string } }
      if (p.dataType !== 'node' || !p.data?.id) return
      const concept = concepts.find((item) => item.id === Number(p.data?.id))
      if (!concept) return
      if (connectModeRef.current && onConnectPair) {
        // 连线模式：先选源节点，再选目标节点 → 回调创建关系
        if (!pendingRef.current) {
          setPendingSource(concept)
        } else {
          onConnectPair(pendingRef.current, concept)
          setPendingSource(null)
        }
        return
      }
      onSelect(concept)
    }
    const handleContextMenu = (params: unknown) => {
      const p = params as {
        dataType?: string
        data?: { id?: string }
        event?: { event?: MouseEvent }
      }
      const mouse = p.event?.event
      const position = mouse ? { x: mouse.clientX, y: mouse.clientY } : { x: 0, y: 0 }
      if (p.dataType === 'node' && p.data?.id && onNodeContextMenu) {
        const concept = concepts.find((item) => item.id === Number(p.data?.id))
        if (concept) onNodeContextMenu(concept, position)
      }
    }
    chart.off('click')
    chart.on('click', handleClick)
    chart.off('contextmenu')
    chart.on('contextmenu', handleContextMenu)
    chart.getZr().off('contextmenu')
    chart.getZr().on('contextmenu', (event: unknown) => {
      const zrEvent = event as { target?: unknown; event?: MouseEvent }
      if (zrEvent.target === undefined && onBlankContextMenu) {
        const mouse = zrEvent.event
        onBlankContextMenu(mouse ? { x: mouse.clientX, y: mouse.clientY } : { x: 0, y: 0 })
      }
    })
  }, [concepts, relations, searchText, onSelect, onNodeContextMenu, onBlankContextMenu, onConnectPair])

  if (concepts.length === 0) {
    return (
      <EmptyState
        icon={Network}
        title="没有可展示的图谱"
        description="请先提取概念，或检查上次提取是否失败"
      />
    )
  }

  return (
    <div
      className="rounded-xl border bg-card"
      onContextMenu={(event) => event.preventDefault()}
    >
      <div className="flex flex-wrap items-center gap-2 border-b p-3">
        <Button
          size="sm"
          variant={connectMode ? 'default' : 'outline'}
          onClick={() => {
            setConnectMode((prev) => !prev)
            setPendingSource(null)
          }}
          title="连线模式：依次点击两个节点创建关系"
        >
          <Spline className="h-3.5 w-3.5" />
          连线模式{connectMode ? '（开）' : ''}
        </Button>
        {connectMode && (
          <p className="text-xs text-muted-foreground">
            {pendingSource
              ? `已选起点「${pendingSource.name}」，请点击目标节点`
              : '请点击第一个节点（关系起点）'}
          </p>
        )}
        <div className="relative w-64 max-w-full">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            placeholder="搜索节点…"
            className="pl-8"
          />
          {searchText.trim() !== '' && (
            <div className="absolute left-0 right-0 top-full z-10 mt-1 max-h-56 overflow-y-auto rounded-md border bg-popover shadow-md">
              {matches.length === 0 ? (
                <p className="px-3 py-2 text-xs text-muted-foreground">无匹配节点</p>
              ) : (
                matches.map((match) => (
                  <button
                    key={match.id}
                    onClick={() => {
                      onSelect(match)
                      setSearchText('')
                    }}
                    className="block w-full truncate px-3 py-2 text-left text-sm transition-colors hover:bg-accent"
                  >
                    {match.name}
                  </button>
                ))
              )}
            </div>
          )}
        </div>
        <p className="ml-auto text-xs text-muted-foreground">
          拖拽移动 · 滚轮缩放 · 点击查看详情
        </p>
      </div>
      <div ref={containerRef} className="h-[520px] w-full" />
    </div>
  )
}
