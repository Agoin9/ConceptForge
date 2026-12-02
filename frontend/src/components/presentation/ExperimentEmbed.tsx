import { Loader2, Play, RotateCcw } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'

import { getExperiment, getExperimentState, runCommand } from '@/api/experiments'
import { ChartArea } from '@/components/experiments/ChartArea'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import type { ExperimentDetail, RunResult, UESParameter } from '@/types'

/** 演示模式内嵌实验：参数滑块 + 图表 + 运行/重置，可直接操作。 */
export function ExperimentEmbed({ experimentId }: { experimentId: number }) {
  const [experiment, setExperiment] = useState<ExperimentDetail | null>(null)
  const [result, setResult] = useState<RunResult | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [exp, state] = await Promise.all([
        getExperiment(experimentId),
        getExperimentState(experimentId),
      ])
      setExperiment(exp)
      setResult(state)
    } finally {
      setLoading(false)
    }
  }, [experimentId])

  useEffect(() => {
    void load()
  }, [load])

  const send = useCallback(
    async (command: 'step' | 'run' | 'pause' | 'reset' | 'update_params', values?: Record<string, unknown>) => {
      setBusy(true)
      try {
        setResult(await runCommand(experimentId, command, values))
      } finally {
        setBusy(false)
      }
    },
    [experimentId],
  )

  if (loading) return <Skeleton className="h-48 w-full" />
  const ues = experiment?.spec
  if (!ues || !result) return <p className="text-sm text-muted-foreground">实验加载失败</p>

  const sliderParams: UESParameter[] = ues.parameters.filter(
    (param) =>
      (param.param_type === 'float' || param.param_type === 'int') &&
      param.min != null &&
      param.max != null,
  )

  return (
    <div className="rounded-lg border bg-background p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-4">
          {sliderParams.slice(0, 4).map((param) => {
            const value = Number(result.params[param.name] ?? param.default)
            const step = param.step ?? (param.param_type === 'int' ? 1 : 0.01)
            return (
              <label key={param.name} className="flex items-center gap-2 text-sm">
                <span className="text-muted-foreground">{param.name}</span>
                <input
                  type="range"
                  min={param.min ?? 0}
                  max={param.max ?? 1}
                  step={step}
                  value={value}
                  onChange={(event) => void send('update_params', { [param.name]: Number(event.target.value) })}
                  className="h-2 w-32 cursor-pointer accent-primary"
                />
                <span className="font-mono text-xs">{value}</span>
              </label>
            )
          })}
        </div>
        <div className="flex gap-2">
          <Button size="sm" onClick={() => void send('run')} disabled={busy}>
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            运行
          </Button>
          <Button size="sm" variant="outline" onClick={() => void send('reset')} disabled={busy}>
            <RotateCcw className="h-3.5 w-3.5" />
            重置
          </Button>
        </div>
      </div>
      <ChartArea visualizations={ues.visualization} vars={result.vars as Record<string, unknown>} />
    </div>
  )
}
