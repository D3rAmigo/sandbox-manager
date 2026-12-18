import { errorSummary } from '@shared/errorSummary'
import { RefreshCw, TriangleAlert } from 'lucide-react'
import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Rich, t } from '../i18n'
import { Button } from './ui'

interface State {
  failed: boolean
  error: unknown
}

/**
 * Catches an error while rendering and shows a short message with a reload button instead of an empty window.
 * It sits outside all providers, so it uses the plain `t()` and no store. Sandboxes keep running either way:
 * they live in sbx, not in this window.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false, error: null }

  static getDerivedStateFromError(error: unknown): State {
    return { failed: true, error }
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('Render error:', error, info.componentStack)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-bg p-6 text-fg">
        <div className="flex max-w-md flex-col gap-3 rounded-xl border border-line-strong bg-surface p-5 shadow-2xl">
          <div className="flex items-center gap-2 text-[15px] font-semibold">
            <TriangleAlert className="size-4 text-amber-500" /> {t('crash.title')}
          </div>
          <p className="text-[13px] text-muted">
            <Rich text={t('crash.body')} />
          </p>
          <code className="break-words rounded-md bg-surface-2 px-2 py-1.5 text-[12px]">{errorSummary(this.state.error)}</code>
          <div>
            <Button variant="primary" icon={<RefreshCw className="size-3.5" />} onClick={() => window.location.reload()}>
              {t('crash.reload')}
            </Button>
          </div>
        </div>
      </div>
    )
  }
}
