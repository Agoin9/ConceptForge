import { useCallback, useEffect, useRef, useState } from 'react'

import {
  getExperiment,
  getExperimentState,
  getVerification,
  runCommand,
  saveExperiment,
} from '@/api/experiments'
import type { ExperimentDetail, RunResult, VerificationRun } from '@/types'

const DEBOUNCE_MS = 300

/**
 * 实验运行器 Hook：加载实验/状态/验证，管理执行指令；
 * 参数修改做 300ms 防抖并自动触发 update_params（实时重算）。
 */
export function useExperimentRunner(experimentId: number) {
  const [experiment, setExperiment] = useState<ExperimentDetail | null>(null)
  const [result, setResult] = useState<RunResult | null>(null)
  const [verification, setVerification] = useState<VerificationRun | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const debounceTimer = useRef<number | null>(null)

  const refresh = useCallback(async () => {
    setError(null)
    try {
      const [exp, state, ver] = await Promise.all([
        getExperiment(experimentId),
        getExperimentState(experimentId),
        getVerification(experimentId),
      ])
      setExperiment(exp)
      setResult(state)
      setVerification(ver)
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }, [experimentId])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const send = useCallback(
    async (command: 'step' | 'run' | 'pause' | 'reset' | 'update_params', values?: Record<string, unknown>) => {
      setBusy(true)
      setError(null)
      try {
        const next = await runCommand(experimentId, command, values)
        setResult(next)
        return next
      } catch (err) {
        setError(err instanceof Error ? err.message : '执行失败')
        return null
      } finally {
        setBusy(false)
      }
    },
    [experimentId],
  )

  /** 参数修改：防抖后 update_params（后端自动重置并重跑） */
  const updateParam = useCallback(
    (name: string, value: unknown) => {
      if (debounceTimer.current !== null) window.clearTimeout(debounceTimer.current)
      debounceTimer.current = window.setTimeout(() => {
        void send('update_params', { [name]: value })
      }, DEBOUNCE_MS)
    },
    [send],
  )

  const save = useCallback(async () => {
    setBusy(true)
    try {
      setExperiment(await saveExperiment(experimentId))
    } finally {
      setBusy(false)
    }
  }, [experimentId])

  /** 加载历史配置（一次更新全部参数并自动重跑） */
  const applyConfig = useCallback(
    (params: Record<string, unknown>) => {
      void send('update_params', params)
    },
    [send],
  )

  return {
    experiment,
    ues: experiment?.spec ?? null,
    result,
    verification,
    loading,
    busy,
    error,
    refresh,
    step: () => send('step'),
    run: () => send('run'),
    pause: () => send('pause'),
    reset: () => send('reset'),
    updateParam,
    applyConfig,
    save,
  }
}
