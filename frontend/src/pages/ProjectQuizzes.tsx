import { GraduationCap, Sparkles } from 'lucide-react'
import { useOutletContext } from 'react-router-dom'

import { EmptyState } from '@/components/common/EmptyState'
import { Button } from '@/components/ui/button'
import type { Project } from '@/types'

/** 学习测验页：基于概念的测验（功能开发中，占位空状态）。 */
export default function ProjectQuizzesPage() {
  const { project } = useOutletContext<{ project: Project }>()

  return (
    <EmptyState
      icon={GraduationCap}
      title="暂无测验"
      description={`项目「${project.name}」尚未生成学习测验。测验生成功能正在开发中。`}
      action={
        <Button disabled>
          <Sparkles className="h-4 w-4" />
          生成测验
        </Button>
      }
    />
  )
}
