import { BookOpen, FileText, Library as LibraryIcon, Search } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { listLibraryDocuments, searchLibrary } from '@/api/platform'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { PageHeader } from '@/components/common/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import type { LibraryDocumentInfo, LibrarySearchResultInfo } from '@/types'
import { formatDate } from '@/utils/format'

/** 论文知识库：跨项目聚合所有论文文档，支持关键词搜索（文档名 + 概念）。 */
export default function LibraryPage() {
  const [documents, setDocuments] = useState<LibraryDocumentInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [result, setResult] = useState<LibrarySearchResultInfo | null>(null)
  const [searching, setSearching] = useState(false)

  const refresh = useCallback(async () => {
    setError(null)
    try {
      setDocuments(await listLibraryDocuments())
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const handleSearch = async () => {
    const q = query.trim()
    if (!q) {
      setResult(null)
      return
    }
    setSearching(true)
    try {
      setResult(await searchLibrary(q))
    } catch (err) {
      setError(err instanceof Error ? err.message : '搜索失败')
    } finally {
      setSearching(false)
    }
  }

  const shown = result ? result.documents : documents

  return (
    <div className="space-y-6">
      <PageHeader title="论文知识库" description="跨项目聚合全部论文文档、章节与概念，检索即达原文" />

      <div className="flex gap-2">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void handleSearch()
            }}
            placeholder="搜索论文文件名或概念关键词…"
            className="pl-8"
          />
        </div>
        <Button variant="outline" onClick={() => void handleSearch()} disabled={searching}>
          {searching ? '搜索中…' : '搜索'}
        </Button>
        {result && (
          <Button variant="ghost" onClick={() => { setQuery(''); setResult(null) }}>
            清除
          </Button>
        )}
      </div>

      {result && (
        <div className="rounded-lg border bg-accent/40 px-4 py-2.5 text-sm text-muted-foreground">
          「{result.query}」匹配 {result.documents.length} 篇文档、{result.concepts.length} 个概念
          {result.concepts.length > 0 && (
            <span className="mt-2 flex flex-wrap gap-1.5">
              {result.concepts.slice(0, 8).map((concept) => (
                <Badge key={concept.id} variant="secondary">
                  {concept.name} · {concept.project_name} · 第 {concept.page_num} 页
                </Badge>
              ))}
            </span>
          )}
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-32 w-full" />
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={refresh} />
      ) : shown.length === 0 ? (
        <EmptyState
          icon={LibraryIcon}
          title={result ? '没有匹配结果' : '论文知识库为空'}
          description={
            result
              ? '换个关键词试试'
              : '在项目中上传论文后，文档会自动聚合到这里'
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((doc) => (
            <Card key={doc.id} className="transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="line-clamp-1 text-base">
                    <FileText className="mr-1.5 inline h-4 w-4 text-muted-foreground" />
                    {doc.filename}
                  </CardTitle>
                  <Badge
                    variant={doc.status === 'success' ? 'outline' : 'secondary'}
                    className={doc.status === 'success' ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'shrink-0'}
                  >
                    {doc.status === 'success' ? '已解析' : doc.status}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-1.5 text-xs text-muted-foreground">
                <p className="flex items-center gap-1.5">
                  <BookOpen className="h-3.5 w-3.5" />
                  {doc.project_name} · {formatDate(doc.created_at)}
                </p>
                <p>{doc.section_count} 个章节 · {doc.concept_count} 个概念</p>
                <Link
                  to={`/projects/${doc.project_id}/documents`}
                  className="inline-block text-primary underline-offset-4 hover:underline"
                >
                  在项目中打开 →
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
