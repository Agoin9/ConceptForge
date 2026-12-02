import { Loader2, UploadCloud } from 'lucide-react'
import { useRef, useState, type DragEvent } from 'react'

import { cn } from '@/lib/utils'

const MAX_SIZE = 50 * 1024 * 1024 // 与后端 MAX_UPLOAD_SIZE 保持一致（50MB）

interface DocumentUploaderProps {
  onUpload: (file: File) => void
  uploading: boolean
  progress: number
}

/** PDF 拖拽上传区：支持拖拽 / 点击选择，带进度条与本地校验。 */
export function DocumentUploader({ onUpload, uploading, progress }: DocumentUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)

  const validate = (file: File | null | undefined): file is File => {
    if (!file) return false
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
    if (!isPdf) {
      setLocalError('仅支持 PDF 文件')
      return false
    }
    if (file.size > MAX_SIZE) {
      setLocalError('文件大小超过 50MB 上限')
      return false
    }
    setLocalError(null)
    return true
  }

  const handleFiles = (files: FileList | null) => {
    const file = files?.[0]
    if (validate(file)) onUpload(file)
  }

  const openPicker = () => {
    if (!uploading) inputRef.current?.click()
  }

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)
    if (!uploading) handleFiles(event.dataTransfer.files)
  }

  return (
    <div className="space-y-2">
      <div
        role="button"
        tabIndex={0}
        onClick={openPicker}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            openPicker()
          }
        }}
        onDragOver={(event) => {
          event.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors',
          dragging ? 'border-primary bg-primary/5' : 'hover:border-primary/50 hover:bg-accent/40',
          uploading && 'pointer-events-none opacity-70',
        )}
      >
        <UploadCloud className={cn('h-8 w-8', dragging ? 'text-primary' : 'text-muted-foreground')} />
        <div className="space-y-1">
          <p className="text-sm font-medium">拖拽 PDF 论文到此处，或点击选择文件</p>
          <p className="text-xs text-muted-foreground">
            仅支持文本版 PDF（扫描件请先 OCR），大小不超过 50MB
          </p>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,application/pdf"
          className="hidden"
          onChange={(event) => {
            handleFiles(event.target.files)
            event.target.value = '' // 允许重复选择同一文件
          }}
        />
      </div>

      {uploading && (
        <div className="space-y-1.5">
          <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Loader2 className="h-3 w-3 animate-spin" />
            上传中 {progress}%
          </p>
        </div>
      )}

      {localError && <p className="text-sm text-destructive">{localError}</p>}
    </div>
  )
}
