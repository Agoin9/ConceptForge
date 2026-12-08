import * as echarts from 'echarts'
import { GitCompareArrows } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'

import { compareRecords, listRecords } from '@/api/platform'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { PageHeader } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import type { CompareMultiResult, RecordInfo } from '@/types'

const SERIES_COLORS = ['#3b82f6', '#f59e0b', '#10b981', '#ef4444']

/** 实验对比分析（多组）：参数差异矩阵 + 指标对比 + 曲线叠加。 */
export default function ExperimentComparePage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [records, setRecords] = useState<RecordInfo[]>([])
  const [selected, setSelected] = useState<number[]>([])
  const [compare, setCompare] = useState<CompareMultiResult | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const chartRef = useRef<HTMLDivElement>(null)
  const chartInstance = useRef<echarts.ECharts | null>(null)

  // 从记录页跳转带 runs 参数时直接选中
  useEffect(() => {
    const runs = (searchParams.get('runs') ?? '')
      .split(',')
      .map(Number)
      .filter((n) => Number.isInteger(n) && n > 0)
    if (runs.length >= 2) setSelected(runs)
  }, [searchParams])

  useEffect(() => {
    listRecords({ limit: 100 })
      .then(setRecords)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : '加载失败'))
      .finally(() => setLoading(false))
  }, [])

  const runCompare = async () => {
    setError(null)
    try {
      setCompare(await compareRecords(selected.slice(0, 4)))
    } catch (err) {
      setError(err instanceof Error ? err.message : '对比失败')
    }
  }

  useEffect(() => {
    if (selected.length >= 2 && records.length > 0) void runCompare()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, records])

  // 曲线叠加图
  useEffect(() => {
    const el = chartRef.current
    if (!el) return
    if (!chartInstance.current) chartInstance.current = echarts.init(el)
    const chart = chartInstance.current
    if (!compare || compare.series.length === 0) return
    const maxLen = Math.max(...compare.series.map((s) => s.data.length))
    chart.setOption(
      {
        tooltip: { trigger: 'axis', confine: true },
        legend: { top: 8, textStyle: { fontSize: 11 } },
        grid: { left: 48, right: 24, top: 40, bottom: 32 },
        xAxis: { type: 'value', name: '迭代' },
        yAxis: { type: 'value', name: compare.series[0]?.name ?? '' },
        series: compare.series.map((series, index) => ({
          name: series.note || `记录 #${series.run_id}`,
          type: 'line',
          data: series.data.map((value, i) => [i + 1, value]),
          lineStyle: { width: 2, color: SERIES_COLORS[index % SERIES_COLORS.length] },
          itemStyle: { color: SERIES_COLORS[index % SERIES_COLORS.length] },
          showSymbol: maxLen < 60,
        })),
      },
      true,
    )
  }, [compare])

  const toggleSelect = (runId: number) => {
    setSelected((prev) =>
      prev.includes(runId)
        ? prev.filter((id) => id !== runId)
        : [...prev, runId].slice(0, 4),
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="实验对比分析"
        description="勾选 2-4 条运行记录，对比参数差异、运行指标与结果曲线"
        action={
          <Button
            variant="outline"
            onClick={() => navigate('/records')}
          >
            去实验记录页选择
          </Button>
        }
      />

      {loading ? (
        <Skeleton className="h-64 w-full" />
      ) : error && !compare ? (
        <ErrorState message={error} />
      ) : records.length === 0 ? (
        <EmptyState
          icon={GitCompareArrows}
          title="没有可对比的记录"
          description="先运行实验并保存记录"
        />
      ) : (
        <>
          <div className="space-y-2">
            <p className="text-sm font-medium">选择记录（当前 {selected.length}/4）</p>
            {records.slice(0, 20).map((record) => (
              <label
                key={record.id}
                className={`flex cursor-pointer items-center gap-3 rounded-md border px-3 py-2 text-sm transition-colors ${
                  selected.includes(record.id) ? 'border-primary bg-accent/50' : 'bg-card hover:bg-accent/40'
                }`}
              >
                <input
                  type="checkbox"
                  checked={selected.includes(record.id)}
                  onChange={() => toggleSelect(record.id)}
                  className="h-3.5 w-3.5 accent-primary"
                />
                <span className="truncate">
                  {record.note || `记录 #${record.id}`}
                  <span className="ml-2 text-xs text-muted-foreground">
                    {record.experiment_name} · {record.project_name} · 第 {record.result.iteration} 轮
                  </span>
                </span>
              </label>
            ))}
          </div>

          {compare && (
            <>
              {/* 参数差异矩阵 */}
              {compare.params_diff.length > 0 && (
                <div className="rounded-xl border bg-card p-4">
                  <p className="mb-2 text-sm font-medium">参数差异</p>
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b text-left text-muted-foreground">
                        <th className="py-1 pr-2 font-medium">参数</th>
                        {compare.runs.map((run) => (
                          <th key={run.id} className="py-1 pr-2 font-medium">
                            {run.note || `#${run.id}`}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {compare.params_diff.map((diff) => (
                        <tr key={diff.key} className="border-b last:border-0">
                          <td className="py-1 pr-2 font-medium">{diff.key}</td>
                          {compare.runs.map((run) => (
                            <td key={run.id} className="bg-amber-500/10 py-1 pr-2 font-mono text-amber-700 dark:text-amber-400">
                              {String(diff.values[String(run.id)] ?? '—')}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* 指标对比 */}
              {compare.metrics.length > 0 && (
                <div className="rounded-xl border bg-card p-4">
                  <p className="mb-2 text-sm font-medium">运行指标</p>
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b text-left text-muted-foreground">
                        <th className="py-1 pr-2 font-medium">指标</th>
                        {compare.runs.map((run) => (
                          <th key={run.id} className="py-1 pr-2 font-medium">
                            {run.note || `#${run.id}`}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {compare.metrics.map((diff) => (
                        <tr key={diff.key} className="border-b last:border-0">
                          <td className="py-1 pr-2 font-medium">{diff.key}</td>
                          {compare.runs.map((run) => (
                            <td key={run.id} className="bg-sky-500/10 py-1 pr-2 font-mono text-sky-700 dark:text-sky-400">
                              {String(diff.values[String(run.id)] ?? '—')}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* 曲线叠加 */}
              {compare.series.length > 0 && (
                <div className="rounded-xl border bg-card p-4">
                  <p className="mb-2 text-sm font-medium">结果曲线叠加</p>
                  <div ref={chartRef} className="h-72 w-full" />
                </div>
              )}

              {compare.params_diff.length === 0 && compare.metrics.length === 0 && (
                <p className="text-sm text-muted-foreground">所选记录参数与指标完全一致</p>
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}
