import { History, Loader2, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'

import { compareRuns, deleteRun, listRuns } from '@/api/experiments'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'
import type { CompareResult, ExperimentRun } from '@/types'
import { formatDate } from '@/utils/format'

interface RunHistoryProps {
  experimentId: number
  onLoadConfig: (params: Record<string, unknown>) => void
  refreshKey: number
}

/** 历史运行记录面板 + 双实验对比视图。 */
export function RunHistory({ experimentId, onLoadConfig, refreshKey }: RunHistoryProps) {
  const [runs, setRuns] = useState<ExperimentRun[]>([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<number[]>([])
  const [compare, setCompare] = useState<CompareResult | null>(null)
  const [comparing, setComparing] = useState(false)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    listRuns(experimentId)
      .then((data) => {
        if (!cancelled) setRuns(data)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [experimentId, refreshKey])

  const toggleSelect = (runId: number) => {
    setSelected((prev) =>
      prev.includes(runId) ? prev.filter((id) => id !== runId) : [...prev, runId].slice(-2),
    )
  }

  const handleCompare = async () => {
    if (selected.length !== 2) return
    setComparing(true)
    try {
      setCompare(await compareRuns(selected[0], selected[1]))
    } finally {
      setComparing(false)
    }
  }

  const handleDelete = async (runId: number) => {
    await deleteRun(runId)
    setRuns((prev) => prev.filter((run) => run.id !== runId))
    setSelected((prev) => prev.filter((id) => id !== runId))
  }

  return (
    <div className="space-y-3 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-sm font-medium">
          <History className="h-4 w-4" />
          历史实验记录（{runs.length}）
        </p>
        <div className="flex items-center gap-2">
          <p className="text-xs text-muted-foreground">
            {selected.length === 2 ? '已选 2 条，可对比' : '勾选两条记录进行对比'}
          </p>
          <Button
            size="sm"
            variant="outline"
            disabled={selected.length !== 2 || comparing}
            onClick={() => void handleCompare()}
          >
            {comparing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            对比所选
          </Button>
        </div>
      </div>

      {loading ? (
        <p className="text-xs text-muted-foreground">加载记录…</p>
      ) : runs.length === 0 ? (
        <p className="text-xs text-muted-foreground">还没有保存的实验记录，点击上方「保存」创建一条</p>
      ) : (
        <div className="space-y-1.5">
          {runs.map((run) => (
            <div
              key={run.id}
              className={`flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs ${
                selected.includes(run.id) ? 'border-primary bg-accent/50' : ''
              }`}
            >
              <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={selected.includes(run.id)}
                  onChange={() => toggleSelect(run.id)}
                  className="h-3.5 w-3.5 accent-primary"
                />
                <span className="min-w-0">
                  <span className="block truncate font-medium">
                    {run.note || `记录 #${run.id}`}
                  </span>
                  <span className="text-muted-foreground">
                    {formatDate(run.created_at)} · 第 {run.result.iteration} 轮 ·{' '}
                    {run.result.converged ? '已收敛' : run.result.loss_exploded ? '发散' : '未收敛'}
                  </span>
                </span>
              </label>
              <div className="flex shrink-0 items-center gap-1.5">
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 px-2 text-xs"
                  onClick={() => onLoadConfig(run.params)}
                >
                  加载配置
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 px-2 text-destructive"
                  onClick={() => void handleDelete(run.id)}
                  aria-label="删除记录"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={compare !== null}
        onClose={() => setCompare(null)}
        title="双实验对比"
        description="参数差异与结果差异高亮展示"
        className="max-w-3xl"
      >
        {compare && <CompareView compare={compare} />}
      </Modal>
    </div>
  )
}

function DiffCell({ value }: { value: unknown }) {
  const text = Array.isArray(value) ? `[${value.length} 项]` : String(value ?? '—')
  return <span className="font-mono">{text}</span>
}

function CompareView({ compare }: { compare: CompareResult }) {
  const sections = [
    { title: '参数差异', items: compare.params_diff },
    { title: '运行指标差异', items: compare.metrics_diff },
    { title: '结果差异', items: compare.result_diff },
  ]
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-md border bg-accent/40 px-3 py-2 text-xs">
          <p className="font-medium">记录 A：{compare.run_a.note || `#${compare.run_a.id}`}</p>
          <p className="text-muted-foreground">
            第 {compare.run_a.result.iteration} 轮 · {compare.run_a.result.converged ? '已收敛' : '未收敛'}
          </p>
        </div>
        <div className="rounded-md border bg-accent/40 px-3 py-2 text-xs">
          <p className="font-medium">记录 B：{compare.run_b.note || `#${compare.run_b.id}`}</p>
          <p className="text-muted-foreground">
            第 {compare.run_b.result.iteration} 轮 · {compare.run_b.result.converged ? '已收敛' : '未收敛'}
          </p>
        </div>
      </div>
      {sections.map(
        (section) =>
          section.items.length > 0 && (
            <div key={section.title}>
              <p className="mb-1 text-xs font-medium text-muted-foreground">{section.title}</p>
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-1 pr-2 font-medium">字段</th>
                    <th className="py-1 pr-2 font-medium">记录 A</th>
                    <th className="py-1 font-medium">记录 B</th>
                  </tr>
                </thead>
                <tbody>
                  {section.items.map((item) => (
                    <tr key={item.key} className="border-b last:border-0">
                      <td className="py-1 pr-2 font-medium">{item.key}</td>
                      <td className="bg-amber-500/10 py-1 pr-2 text-amber-700 dark:text-amber-400">
                        <DiffCell value={item.value_a} />
                      </td>
                      <td className="bg-sky-500/10 py-1 text-sky-700 dark:text-sky-400">
                        <DiffCell value={item.value_b} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ),
      )}
      {sections.every((section) => section.items.length === 0) && (
        <p className="text-sm text-muted-foreground">两次记录的参数与结果完全一致</p>
      )}
    </div>
  )
}
