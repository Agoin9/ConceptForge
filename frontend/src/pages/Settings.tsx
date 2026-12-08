import { KeyRound, Moon, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'

import { getDeepSeekStatus } from '@/api/platform'
import { PageHeader } from '@/components/common/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useTheme } from '@/hooks/useTheme'
import type { DeepSeekStatusInfo } from '@/types'

/** 系统设置：主题切换 + DeepSeek 配置状态。 */
export default function SettingsPage() {
  const { theme, toggleTheme } = useTheme()
  const [status, setStatus] = useState<DeepSeekStatusInfo | null>(null)

  useEffect(() => {
    void getDeepSeekStatus()
      .then(setStatus)
      .catch(() => setStatus(null))
  }, [])

  return (
    <div className="space-y-6">
      <PageHeader title="系统设置" description="主题偏好与 AI 服务配置状态" />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">外观主题</CardTitle>
          <CardDescription>当前：{theme === 'dark' ? '深色模式' : '浅色模式'}，切换后自动保存</CardDescription>
        </CardHeader>
        <CardContent className="flex gap-2">
          <button
            onClick={toggleTheme}
            className="flex items-center gap-2 rounded-md border px-4 py-2 text-sm transition-colors hover:bg-accent"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            切换为{theme === 'dark' ? '浅色' : '深色'}模式
          </button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <KeyRound className="h-4 w-4" />
            DeepSeek AI 服务
          </CardTitle>
          <CardDescription>
            配置位置：backend/.env（修改后需重启后端）
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {status === null ? (
            <Skeleton className="h-16 w-full" />
          ) : (
            <>
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">连接状态：</span>
                {status.configured ? (
                  <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    已配置
                  </Badge>
                ) : (
                  <Badge variant="destructive">未配置（AI 功能降级运行）</Badge>
                )}
              </div>
              {status.key_hint && (
                <p className="text-muted-foreground">
                  Key：<span className="font-mono">{status.key_hint}</span>
                </p>
              )}
              <p className="text-muted-foreground">接口地址：{status.base_url}</p>
              <p className="text-muted-foreground">模型：{status.model}</p>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
