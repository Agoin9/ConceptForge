import { SearchX } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

import { EmptyState } from '@/components/common/EmptyState'
import { Button } from '@/components/ui/button'

export default function NotFoundPage() {
  const navigate = useNavigate()

  return (
    <EmptyState
      icon={SearchX}
      title="页面不存在"
      description="你访问的页面不存在或已被移除"
      action={<Button onClick={() => navigate('/')}>返回首页</Button>}
    />
  )
}
