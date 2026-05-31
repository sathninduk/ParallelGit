import { CheckCircle2, XCircle, Info, AlertTriangle, X } from 'lucide-react'
import { useAppStore, type Toast } from '../store'

const iconMap: Record<Toast['type'], typeof Info> = {
  success: CheckCircle2,
  error: XCircle,
  info: Info,
  warn: AlertTriangle,
}

const colorMap: Record<Toast['type'], string> = {
  success: 'var(--green)',
  error: 'var(--red)',
  info: 'var(--accent)',
  warn: 'var(--yellow)',
}

export default function ToastContainer() {
  const toasts = useAppStore((s) => s.toasts)
  const removeToast = useAppStore((s) => s.removeToast)

  if (toasts.length === 0) return null

  return (
    <div className="toast-container">
      {toasts.map((toast) => {
        const Icon = iconMap[toast.type]
        return (
          <div key={toast.id} className={`toast toast-${toast.type}`}>
            <Icon size={16} style={{ color: colorMap[toast.type], flexShrink: 0 }} />
            <span className="flex-1">{toast.message}</span>
            <button
              className="btn btn-ghost btn-icon-sm"
              onClick={() => removeToast(toast.id)}
              style={{ marginLeft: 'auto' }}
            >
              <X size={14} />
            </button>
          </div>
        )
      })}
    </div>
  )
}
