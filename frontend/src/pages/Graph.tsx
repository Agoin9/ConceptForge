import * as echarts from 'echarts'
import { Network } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { getGraphOverview } from '@/api/platform'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { PageHeader } from '@/components/common/PageHeader'
import { Skeleton } from '@/components/ui/skeleton'
import { CONCEPT_CATEGORY_LABELS } from '@/components/knowledge/KnowledgeGraph'
import type { GraphOverview } from '@/types'

const CATEGORY_COLORS: Record<string, string> = {
  problem: '#f59e0b',
  concept: '#3b82f6',
  formula: '#8b5cf6',
  algorithm: '#10b981',
  parameter: '#ef4444',
  io: '#06b6d4',
}

/** 研究知识图谱（全局版）：跨项目概念网络，点击节点进入项目内图谱。 */
export default function GraphPage() {
  const navigate = useNavigate()
  const [overview, setOverview] = useState<GraphOverview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<echarts.ECharts | null>(null)

  useEffect(() => {
    getGraphOverview()
      .then(setOverview)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : '加载失败'))
      .finally(() => setLoading(false))
  }, [])

  const resizeHandlerRef = useRef<(() => void) | null>(null)

  // 图表初始化与渲染合并：容器在数据到达后才渲染，
  // 因此必须在 overview 就绪后再初始化（不能用挂载时的一次性 effect）
  useEffect(() => {
    const el = containerRef.current
    if (!el || !overview || overview.nodes.length === 0) return
    let chart = chartRef.current
    if (!chart) {
      const created = echarts.init(el)
      chartRef.current = created
      chart = created
      const handleResize = () => created.resize()
      window.addEventListener('resize', handleResize)
      resizeHandlerRef.current = handleResize
    }
    const nodes = overview.nodes.map((node) => ({
      id: String(node.id),
      name: node.name,
      category: node.concept_type,
      symbolSize: 24,
      project_name: node.project_name,
    }))
    const links = overview.edges.map((edge) => ({
      source: String(edge.source),
      target: String(edge.target),
    }))
    chart.setOption(
      {
        tooltip: {
          confine: true,
          formatter: (params: unknown) => {
            const p = params as { dataType?: string; data?: { name?: string; category?: string; project_name?: string } }
            if (p.dataType !== 'node' || !p.data) return ''
            const label = CONCEPT_CATEGORY_LABELS[p.data.category ?? 'concept'] ?? p.data.category
            return `<b>${p.data.name ?? ''}</b><br/>${label}<br/>${p.data.project_name ?? ''}`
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
            categories: Object.entries(CATEGORY_COLORS).map(([name, color]) => ({ name, itemStyle: { color } })),
            label: { show: true, position: 'right', fontSize: 11 },
            lineStyle: { curveness: 0.15, width: 1.5, opacity: 0.6 },
            emphasis: { focus: 'adjacency' },
            force: { repulsion: 260, edgeLength: [50, 130], gravity: 0.08 },
          },
        ],
      } as echarts.EChartsOption,
      true,
    )
    const handleClick = (params: unknown) => {
      const p = params as { dataType?: string; data?: { id?: string; project_name?: string } }
      const nodeId = p.data?.id
      if (p.dataType !== 'node' || !nodeId) return
      const node = overview.nodes.find((n) => String(n.id) === String(nodeId))
      if (node) navigate(`/projects/${node.project_id}/knowledge`)
    }
    chart.off('click')
    chart.on('click', handleClick)
  }, [overview, navigate])

  // 卸载清理
  useEffect(() => {
    return () => {
      if (resizeHandlerRef.current) {
        window.removeEventListener('resize', resizeHandlerRef.current)
      }
      chartRef.current?.dispose()
      chartRef.current = null
    }
  }, [])

  return (
    <div className="space-y-6">
      <PageHeader
        title="研究知识图谱"
        description="跨项目关联全部论文概念与关系，点击节点进入对应项目的图谱详情"
      />
      {loading ? (
        <Skeleton className="h-[560px] w-full" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => window.location.reload()} />
      ) : !overview || overview.nodes.length === 0 ? (
        <EmptyState
          icon={Network}
          title="还没有概念数据"
          description="先在项目内上传论文并提取概念，概念会自动聚合到全局图谱"
        />
      ) : (
        <div className="rounded-xl border bg-card p-3">
          <p className="px-2 pb-2 text-xs text-muted-foreground">
            {overview.nodes.length} 个概念 · {overview.edges.length} 条关系 · 拖拽/滚轮缩放
          </p>
          <div ref={containerRef} className="h-[560px] w-full" />
        </div>
      )}
    </div>
  )
}
