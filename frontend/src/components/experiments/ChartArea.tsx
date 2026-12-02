import * as echarts from 'echarts'
import { BarChart3 } from 'lucide-react'
import { useEffect, useRef } from 'react'

import { EmptyState } from '@/components/common/EmptyState'
import type { UESVisualization } from '@/types'

interface ChartAreaProps {
  visualizations: UESVisualization[]
  vars: Record<string, unknown>
}

function resolve(vars: Record<string, unknown>, name: string | undefined): unknown {
  if (!name) return undefined
  return vars[name]
}

function toArray(value: unknown): number[] {
  if (Array.isArray(value)) {
    const flat = value.flat(Infinity)
    return flat.map((item) => Number(item)).filter((n) => Number.isFinite(n))
  }
  return []
}

/** 单个 ECharts 图表组件。 */
function ChartCard({ viz, vars }: { viz: UESVisualization; vars: Record<string, unknown> }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<echarts.ECharts | null>(null)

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
    const b = viz.bindings
    const chartType = viz.chart_type
    let option: echarts.EChartsOption

    if (chartType === 'line' || chartType === 'scatter') {
      const y = toArray(resolve(vars, b.y ?? b.value))
      const x = toArray(resolve(vars, b.x))
      const xAxis = x.length ? x : y.map((_, index) => index + 1)
      const type = chartType === 'line' ? 'line' : 'scatter'
      option = {
        tooltip: { trigger: 'axis', confine: true },
        grid: { left: 48, right: 24, top: 32, bottom: 32 },
        xAxis: { type: 'value' },
        yAxis: { type: 'value' },
        series: [
          {
            type,
            data: y.map((value, index) => [xAxis[index] ?? index + 1, value]),
            showSymbol: chartType === 'scatter' || y.length < 50,
            lineStyle: { width: 2 },
          },
        ],
      } as echarts.EChartsOption
    } else if (chartType === 'bar') {
      const y = toArray(resolve(vars, b.y ?? b.value))
      option = {
        tooltip: { trigger: 'axis', confine: true },
        grid: { left: 48, right: 24, top: 32, bottom: 32 },
        xAxis: { type: 'category', data: y.map((_, index) => String(index + 1)) },
        yAxis: { type: 'value' },
        series: [{ type: 'bar', data: y }],
      } as echarts.EChartsOption
    } else if (chartType === 'heatmap' || chartType === 'contour' || chartType === 'surface') {
      const zRaw = resolve(vars, b.z ?? b.value)
      const z = toArray(zRaw)
      if (z.length === 0) {
        option = {} as echarts.EChartsOption
        chart.setOption(option, true)
        return
      }
      const n = Math.floor(Math.sqrt(z.length))
      const data: [number, number, number][] = []
      for (let i = 0; i < n * n && i < z.length; i++) {
        data.push([i % n, Math.floor(i / n), z[i]])
      }
      option = {
        tooltip: { confine: true },
        grid: { left: 48, right: 24, top: 32, bottom: 32 },
        xAxis: { type: 'category' },
        yAxis: { type: 'category' },
        visualMap: { min: Math.min(...z, 0), max: Math.max(...z, 1), orient: 'horizontal', left: 'center', bottom: 0, calculable: true },
        series: [{ type: 'heatmap', data }],
      } as echarts.EChartsOption
    } else {
      option = {} as echarts.EChartsOption
    }

    chart.setOption(option, true)
  }, [viz, vars])

  return (
    <div className="space-y-2">
      {viz.title && <p className="text-sm font-medium">{viz.title}</p>}
      <div ref={containerRef} className="h-56 w-full rounded-md border bg-background" />
    </div>
  )
}

/** 中间可视化区：按 UES visualization 自动渲染图表。 */
export function ChartArea({ visualizations, vars }: ChartAreaProps) {
  if (visualizations.length === 0) {
    return (
      <EmptyState
        icon={BarChart3}
        title="没有可视化配置"
        description="UES 中未定义 visualization 组件"
      />
    )
  }
  return (
    <div className="space-y-4 p-4">
      {visualizations.map((viz) => (
        <ChartCard key={viz.id} viz={viz} vars={vars} />
      ))}
    </div>
  )
}
