import { RotateCcw, Zap } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { UESDocument, UESInteraction, UESParameter } from '@/types'

interface ParamControlsProps {
  ues: UESDocument
  params: Record<string, unknown>
  onUpdate: (name: string, value: unknown) => void
  onRun: () => void
  onReset: () => void
  busy: boolean
}

/** 左侧参数控制区：按 UES 的 interactions+parameters 自动渲染控件。 */
export function ParamControls({ ues, params, onUpdate, onReset, onRun, busy }: ParamControlsProps) {
  const interactionByTarget = new Map<string, UESInteraction>()
  for (const interaction of ues.interactions) {
    if (!interactionByTarget.has(interaction.target)) {
      interactionByTarget.set(interaction.target, interaction)
    }
  }

  const renderControl = (param: UESParameter) => {
    const interaction = interactionByTarget.get(param.name)
    const value = params[param.name] as number | string | boolean | undefined

    if (param.param_type === 'enum' && param.options?.length) {
      return (
        <select
          value={String(value ?? param.default)}
          onChange={(event) => onUpdate(param.name, event.target.value)}
          className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          {param.options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      )
    }

    if (
      (param.param_type === 'float' || param.param_type === 'int') &&
      param.min !== undefined &&
      param.min !== null &&
      param.max !== undefined &&
      param.max !== null &&
      interaction?.interaction_type === 'slider'
    ) {
      const step = param.step ?? (param.param_type === 'int' ? 1 : 0.01)
      return (
        <div className="flex items-center gap-2">
          <input
            type="range"
            min={param.min}
            max={param.max}
            step={step}
            value={Number(value ?? param.default)}
            onChange={(event) => onUpdate(param.name, Number(event.target.value))}
            className="h-2 w-full cursor-pointer accent-primary"
          />
          <span className="w-16 shrink-0 text-right font-mono text-xs text-muted-foreground">
            {Number(value ?? param.default).toPrecision(4)}
          </span>
        </div>
      )
    }

    if (param.param_type === 'bool') {
      return (
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={Boolean(value ?? param.default)}
            onChange={(event) => onUpdate(param.name, event.target.checked)}
            className="h-4 w-4 accent-primary"
          />
          启用
        </label>
      )
    }

    return (
      <Input
        type={param.param_type === 'int' ? 'number' : 'text'}
        step={param.step ?? undefined}
        value={String(value ?? param.default ?? '')}
        onChange={(event) =>
          onUpdate(
            param.name,
            param.param_type === 'int' || param.param_type === 'float'
              ? Number(event.target.value)
              : event.target.value,
          )
        }
      />
    )
  }

  return (
    <div className="flex h-full flex-col">
      <div className="space-y-4 overflow-y-auto p-4">
        {ues.parameters.map((param) => (
          <div key={param.name} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <Label htmlFor={`param-${param.name}`} className="text-xs">
                {param.name}
              </Label>
              {param.unit && <span className="text-xs text-muted-foreground">{param.unit}</span>}
            </div>
            <div id={`param-${param.name}`}>{renderControl(param)}</div>
            {param.description && (
              <p className="text-xs leading-4 text-muted-foreground">{param.description}</p>
            )}
          </div>
        ))}
      </div>

      <div className="flex gap-2 border-t p-3">
        <Button size="sm" variant="outline" onClick={onReset} disabled={busy} className="flex-1">
          <RotateCcw className="h-3.5 w-3.5" />
          重置
        </Button>
        <Button size="sm" onClick={onRun} disabled={busy} className="flex-1">
          <Zap className="h-3.5 w-3.5" />
          应用并运行
        </Button>
      </div>
    </div>
  )
}
