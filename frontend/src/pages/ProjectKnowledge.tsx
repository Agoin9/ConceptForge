import { AlertTriangle, Loader2, Network, Sparkles } from 'lucide-react'
import { useCallback, useState } from 'react'
import { useOutletContext } from 'react-router-dom'

import { deleteConcept, deleteRelation } from '@/api/concepts'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { PageHeader } from '@/components/common/PageHeader'
import { ConceptDetail } from '@/components/knowledge/ConceptDetail'
import { ConceptEditor } from '@/components/knowledge/ConceptEditor'
import { KnowledgeGraph } from '@/components/knowledge/KnowledgeGraph'
import { RelationDialog } from '@/components/knowledge/RelationDialog'
import { Button } from '@/components/ui/button'
import { ConfirmModal } from '@/components/ui/ConfirmModal'
import { Skeleton } from '@/components/ui/skeleton'
import { useToast } from '@/components/ui/toast'
import { useKnowledge } from '@/hooks/useKnowledge'
import type { Concept, ConceptRelation, Project } from '@/types'

interface ContextMenuState {
  x: number
  y: number
  concept: Concept | null // null = 空白处
}

/** 知识图谱页：概念提取触发、ECharts 关系图、右键增删改与连线创建关系。 */
export default function ProjectKnowledgePage() {
  const { project } = useOutletContext<{ project: Project }>()
  const toast = useToast()
  const { extraction, concepts, relations, loading, error, extracting, extract, refresh } =
    useKnowledge(project.id)
  const [selected, setSelected] = useState<Concept | null>(null)

  // 右键菜单 / 编辑器 / 关系对话框 / 删除确认
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null)
  const [editorOpen, setEditorOpen] = useState(false)
  const [editorInitial, setEditorInitial] = useState<Concept | null>(null)
  const [relationDialog, setRelationDialog] = useState<{
    initial?: ConceptRelation | null
    source?: Concept | null
    target?: Concept | null
  } | null>(null)
  const [confirmState, setConfirmState] = useState<
    { kind: 'concept'; id: number; name: string } | { kind: 'relation'; id: number; name: string } | null
  >(null)
  const [confirming, setConfirming] = useState(false)

  const isProcessing =
    extraction?.status === 'pending' || extraction?.status === 'processing'

  const handleSelect = useCallback((concept: Concept | null) => {
    setSelected(concept)
  }, [])

  const handleExtract = () => {
    setSelected(null)
    void extract()
  }

  const handleSaved = useCallback(() => {
    void refresh()
  }, [refresh])

  const handleConfirmDelete = async () => {
    if (!confirmState) return
    setConfirming(true)
    try {
      if (confirmState.kind === 'concept') {
        await deleteConcept(confirmState.id)
        toast.success('概念已删除（连带关系）')
        if (selected?.id === confirmState.id) setSelected(null)
      } else {
        await deleteRelation(confirmState.id)
        toast.success('关系已删除')
      }
      setConfirmState(null)
      void refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除失败')
    } finally {
      setConfirming(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="知识图谱"
        description={`项目「${project.name}」的概念提取与关系图谱，AI 提取内容均标注原文依据`}
        action={
          <Button onClick={handleExtract} disabled={extracting || isProcessing}>
            {extracting || isProcessing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            {concepts.length > 0 ? '重新提取' : '提取概念'}
          </Button>
        }
      />

      {isProcessing && (
        <div className="flex items-center gap-2 rounded-lg border bg-accent/50 px-4 py-3 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
          AI 正在提取概念与关系（通常需要数十秒），请稍候…
        </div>
      )}

      {!isProcessing && extraction?.status === 'failed' && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          提取失败：{extraction.error_message ?? '未知错误'}
        </div>
      )}

      {!isProcessing &&
        extraction?.status === 'success' &&
        extraction.method === 'fallback' && (
          <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-400">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{extraction.error_message ?? 'DeepSeek 调用失败，已降级为规则提取'}</span>
          </div>
        )}

      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-[520px] w-full" />
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={refresh} />
      ) : concepts.length === 0 ? (
        <EmptyState
          icon={Network}
          title="还没有知识图谱"
          description={
            extraction?.status === 'failed'
              ? `上次提取失败：${extraction.error_message ?? '未知错误'}`
              : '点击「提取概念」，AI 将从论文方法章节提取核心问题、关键概念、数学公式、算法步骤、关键参数与输入输出'
          }
          action={
            <Button onClick={handleExtract} disabled={isProcessing}>
              <Sparkles className="h-4 w-4" />
              提取概念
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
          <KnowledgeGraph
            concepts={concepts}
            relations={relations}
            onSelect={handleSelect}
            onNodeContextMenu={(concept, position) => setContextMenu({ ...position, concept })}
            onBlankContextMenu={(position) => setContextMenu({ ...position, concept: null })}
            onConnectPair={(source, target) =>
              setRelationDialog({ source, target, initial: null })
            }
          />
          <div className="rounded-xl border bg-card p-5">
            {selected ? (
              <ConceptDetail
                concept={selected}
                relations={relations}
                onEdit={(concept) => {
                  setEditorInitial(concept)
                  setEditorOpen(true)
                }}
                onEditRelation={(relation) => setRelationDialog({ initial: relation })}
                onDeleteRelation={(relation) =>
                  setConfirmState({
                    kind: 'relation',
                    id: relation.id,
                    name: `${relation.source_name} → ${relation.target_name}`,
                  })
                }
              />
            ) : (
              <p className="text-sm text-muted-foreground">
                点击图谱中的节点查看详情；右键节点或空白处可增删改；打开「连线模式」点击两个节点创建关系
              </p>
            )}
          </div>
        </div>
      )}

      {/* 右键菜单 */}
      {contextMenu && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setContextMenu(null)} />
          <div
            className="fixed z-50 w-44 overflow-hidden rounded-md border bg-popover py-1 shadow-md"
            style={{ left: contextMenu.x, top: contextMenu.y }}
          >
            {contextMenu.concept ? (
              <>
                <button
                  className="block w-full px-3 py-2 text-left text-sm transition-colors hover:bg-accent"
                  onClick={() => {
                    setRelationDialog({ source: contextMenu.concept, target: selected, initial: null })
                    setContextMenu(null)
                  }}
                >
                  添加关联概念（创建关系）
                </button>
                <button
                  className="block w-full px-3 py-2 text-left text-sm transition-colors hover:bg-accent"
                  onClick={() => {
                    setEditorInitial(contextMenu.concept)
                    setEditorOpen(true)
                    setContextMenu(null)
                  }}
                >
                  编辑概念
                </button>
                <button
                  className="block w-full px-3 py-2 text-left text-sm text-destructive transition-colors hover:bg-accent"
                  onClick={() => {
                    setConfirmState({
                      kind: 'concept',
                      id: contextMenu.concept!.id,
                      name: contextMenu.concept!.name,
                    })
                    setContextMenu(null)
                  }}
                >
                  删除概念
                </button>
              </>
            ) : (
              <button
                className="block w-full px-3 py-2 text-left text-sm transition-colors hover:bg-accent"
                onClick={() => {
                  setEditorInitial(null)
                  setEditorOpen(true)
                  setContextMenu(null)
                }}
              >
                新增概念
              </button>
            )}
          </div>
        </>
      )}

      {/* 概念编辑器（新增/修订/公式修正） */}
      <ConceptEditor
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        onSaved={handleSaved}
        projectId={project.id}
        initial={editorInitial}
      />

      {/* 关系创建/编辑 */}
      {relationDialog && (
        <RelationDialog
          open
          onClose={() => setRelationDialog(null)}
          onSaved={handleSaved}
          projectId={project.id}
          initial={relationDialog.initial ?? null}
          source={relationDialog.source ?? null}
          target={relationDialog.target ?? null}
        />
      )}

      {/* 删除二次确认 */}
      <ConfirmModal
        open={confirmState !== null}
        onClose={() => setConfirmState(null)}
        loading={confirming}
        title={confirmState?.kind === 'concept' ? '删除概念' : '删除关系'}
        description={
          confirmState?.kind === 'concept'
            ? `确定删除概念「${confirmState?.name ?? ''}」？其关联的关系将一并删除，此操作不可撤销。`
            : `确定删除关系「${confirmState?.name ?? ''}」？此操作不可撤销。`
        }
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  )
}
