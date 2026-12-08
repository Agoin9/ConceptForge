import { CheckCircle2, ClipboardList, Play, XCircle } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { listRecords } from '@/api/platform'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { PageHeader } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import type { RecordInfo } from '@/types'
import { formatDate } from '@/utils/format'

/** 实验记录（全局）：跨实验聚合全部运行记录，勾选后跳转对比。 */
export default function ExperimentRecordsPage() {
  const navigate = useNavigate()
  const [records, setRecords] = useState<RecordInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<number[]>([])

  const refresh = useCallback(async () => {
    setError(null)
    try {
      setRecords(await listRecords({ limit: 100 }))
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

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
        title="实验记录"
        description="全部实验的运行记录（参数配置 + 结果快照），勾选 2-4 条进入对比分析"
        action={
          <Button
            variant="outline"
            disabled={selected.length < 2}
            onClick={() => navigate(`/compare?runs=${selected.join(',')}`)}
          >
            对比所选（{selected.length}）
          </Button>
        }
      />

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, index) => (
            <Skeleton key={index} className="h-16 w-full" />
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={refresh} />
      ) : records.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="还没有实验记录"
          description="在交互式实验中点击「保存实验」后，记录会聚合到这里"
        />
      ) : (
        <div className="space-y-2">
          {records.map((record) => (
            <div
              key={record.id}
              className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 transition-colors ${
                selected.includes(record.id) ? 'border-primary bg-accent/50' : 'bg-card'
              }`}
            >
              <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={selected.includes(record.id)}
                  onChange={() => toggleSelect(record.id)}
                  className="mt-1 h-3.5 w-3.5 accent-primary"
                />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">
                    {record.note || `记录 #${record.id}`}
                    <span className="ml-2 font-normal text-muted-foreground">
                      {record.experiment_name} · {record.project_name}
                    </span>
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {formatDate(record.created_at)} · 第 {record.result.iteration} 轮 ·{' '}
                    {record.result.converged ? (
                      <span className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-3 w-3" /> 已收敛
                      </span>
                    ) : record.result.loss_exploded ? (
                      <span className="inline-flex items-center gap-0.5 text-destructive">
                        <XCircle className="h-3 w-3" /> 发散
                      </span>
                    ) : (
                      '未收敛'
                    )}
                    <span className="ml-3 font-mono">
                      {Object.entries(record.params)
                        .slice(0, 4)
                        .map(([key, value]) => `${key}=${String(value)}`)
                        .join(' · ')}
                    </span>
                  </span>
                </span>
              </label>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  navigate(
                    `/projects/${record.project_id}/experiments/${record.experiment_id}`,
                  )
                }
              >
                <Play className="h-3.5 w-3.5" />
                打开实验
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
