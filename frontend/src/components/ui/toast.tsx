import { CheckCircle2, Info, XCircle } from 'lucide-react'
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'

type ToastType = 'success' | 'error' | 'info'

interface ToastItem {
  id: number
  type: ToastType
  message: string
}

interface ToastContextValue {
  toast: (type: ToastType, message: string) => void
  success: (message: string) => void
  error: (message: string) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

let nextId = 1

/** 全局轻量提示（右下角，自动消失）。 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])

  const push = useCallback((type: ToastType, message: string) => {
    const id = nextId++
    setToasts((prev) => [...prev.slice(-3), { id, type, message }])
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id))
    }, 3500)
  }, [])

  return (
    <ToastContext.Provider
      value={{
        toast: push,
        success: (message) => push('success', message),
        error: (message) => push('error', message),
      }}
    >
      {children}
      <div className="pointer-events-none fixed bottom-6 right-6 z-100 flex flex-col gap-2">
        {toasts.map((item) => (
          <div
            key={item.id}
            className="animate-fade-in-up pointer-events-auto flex max-w-sm items-center gap-2 rounded-lg border bg-background px-4 py-2.5 text-sm shadow-lg"
          >
            {item.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
            ) : item.type === 'error' ? (
              <XCircle className="h-4 w-4 shrink-0 text-destructive" />
            ) : (
              <Info className="h-4 w-4 shrink-0 text-primary" />
            )}
            <span className="min-w-0 wrap-break-word">{item.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast 必须在 ToastProvider 内使用')
  return context
}
