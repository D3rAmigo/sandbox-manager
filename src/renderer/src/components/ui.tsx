import { Check, ChevronDown, CircleCheck, CircleX, Copy, Info, LoaderCircle, TriangleAlert, X } from 'lucide-react'
import { type ButtonHTMLAttributes, type ReactNode, useCallback, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useI18n } from '../i18n'

export function cx(...c: (string | false | null | undefined)[]): string {
  return c.filter(Boolean).join(' ')
}

type Variant = 'primary' | 'default' | 'subtle' | 'danger' | 'ghost'

export function Button({
  variant = 'default',
  size = 'md',
  icon,
  busy,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md'; icon?: ReactNode; busy?: boolean }) {
  const v: Record<Variant, string> = {
    primary: 'bg-accent text-accent-fg hover:brightness-110 border-transparent',
    default: 'bg-surface-2 hover:bg-surface-3 border-line text-fg',
    subtle: 'bg-transparent hover:bg-surface-2 border-transparent text-fg',
    danger: 'bg-bad/15 hover:bg-bad/25 text-bad border-bad/30',
    ghost: 'bg-transparent hover:bg-surface-3 border-transparent text-muted hover:text-fg'
  }
  return (
    <button
      {...rest}
      disabled={rest.disabled || busy}
      className={cx(
        'inline-flex items-center justify-center gap-1.5 rounded-md border font-medium transition-all duration-150 active:scale-[0.98] disabled:opacity-45 disabled:pointer-events-none whitespace-nowrap',
        size === 'sm' ? 'h-7 px-2.5 text-[12.5px]' : 'h-8 px-3 text-[13px]',
        v[variant],
        className
      )}
    >
      {busy ? <LoaderCircle className="size-3.5 animate-spin" /> : icon}
      {children}
    </button>
  )
}

export function IconButton({ title, className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { title: string }) {
  return (
    <button
      {...rest}
      title={title}
      aria-label={title}
      className={cx(
        'inline-flex size-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface-3 hover:text-fg disabled:opacity-40',
        className
      )}
    >
      {children}
    </button>
  )
}

export function Badge({
  tone = 'neutral',
  children,
  className
}: {
  tone?: 'neutral' | 'ok' | 'bad' | 'warn' | 'accent'
  children: ReactNode
  className?: string
}) {
  const t = {
    neutral: 'bg-surface-3 text-muted',
    ok: 'bg-ok/15 text-ok',
    bad: 'bg-bad/15 text-bad',
    warn: 'bg-warn/15 text-warn',
    accent: 'bg-accent/15 text-accent'
  }[tone]
  return <span className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-medium', t, className)}>{children}</span>
}

export function StatusBadge({ status }: { status: string }) {
  const { t } = useI18n()
  const running = status === 'running'
  const label = running ? t('status.running') : status === 'stopped' ? t('status.stopped') : status
  return (
    <Badge tone={running ? 'ok' : status === 'stopped' ? 'neutral' : 'warn'}>
      <span className={cx('size-1.5 rounded-full', running ? 'bg-ok shadow-[0_0_6px_var(--ok)]' : 'bg-muted')} />
      {label}
    </Badge>
  )
}

export function Card({ children, className, onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  return (
    <div onClick={onClick} className={cx('rounded-lg border border-line bg-surface shadow-[0_1px_2px_rgba(0,0,0,0.12)]', className)}>
      {children}
    </div>
  )
}

export function Spinner({ className }: { className?: string }) {
  return <LoaderCircle className={cx('size-4 animate-spin text-muted', className)} />
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the control is passed in as children, which labels it implicitly.
    <label className="block">
      <div className="mb-1 text-[12.5px] font-medium text-fg">{label}</div>
      {children}
      {hint && <div className="mt-1 text-[11.5px] text-muted">{hint}</div>}
    </label>
  )
}

export const inputCls =
  'h-8 w-full rounded-md border border-line bg-surface-2 px-2.5 text-[13px] text-fg outline-none transition-colors placeholder:text-muted/70 focus:border-accent focus:bg-surface'

export type SelectOption = { value: string; label: string }

/**
 * Replaces the native <select>: Chromium draws that popup itself and highlights the hovered entry in system
 * blue. This list follows the theme (accent for the chosen entry) and is drawn in a portal, so dialogs and
 * scrolling areas cannot clip it. Works controlled (value) or uncontrolled (defaultValue).
 * Keyboard: arrows, Home/End, Enter, Space, Escape (closes only the list, not a dialog around it), Tab.
 */
export function Select({
  value,
  defaultValue,
  onChange,
  options,
  ariaLabel,
  className,
  disabled
}: {
  value?: string
  defaultValue?: string
  onChange: (value: string) => void
  options: SelectOption[]
  ariaLabel?: string
  className?: string
  disabled?: boolean
}) {
  const [inner, setInner] = useState(defaultValue ?? options[0]?.value ?? '')
  const current = value ?? inner
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [box, setBox] = useState<{ left: number; width: number; top?: number; bottom?: number } | null>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const uid = useId()
  const selected = Math.max(
    0,
    options.findIndex((o) => o.value === current)
  )

  const show = () => {
    const el = btn.current
    if (!el || disabled || options.length === 0) return
    const r = el.getBoundingClientRect()
    const height = Math.min(options.length * 34 + 10, 280)
    const width = Math.max(r.width, 160)
    const left = Math.max(8, r.left + width > window.innerWidth - 12 ? r.right - width : r.left)
    const up = r.bottom + height + 12 > window.innerHeight && r.top > height + 12
    setBox(up ? { left, width, bottom: window.innerHeight - r.top + 4 } : { left, width, top: r.bottom + 4 })
    setActive(selected)
    setOpen(true)
  }
  const close = useCallback(() => setOpen(false), [])
  const pick = (i: number) => {
    const o = options[i]
    if (o) {
      setInner(o.value)
      onChange(o.value)
    }
    close()
    btn.current?.focus()
  }

  useEffect(() => {
    if (!open) return
    const outside = (e: MouseEvent) => {
      const n = e.target as Node
      if (!list.current?.contains(n) && !btn.current?.contains(n)) close()
    }
    const away = (e: Event) => {
      if (!list.current?.contains(e.target as Node)) close()
    }
    document.addEventListener('mousedown', outside)
    window.addEventListener('scroll', away, true)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('mousedown', outside)
      window.removeEventListener('scroll', away, true)
      window.removeEventListener('resize', close)
    }
  }, [open, close])

  useEffect(() => {
    if (open) document.getElementById(`${uid}-${active}`)?.scrollIntoView({ block: 'nearest' })
  }, [open, active, uid])

  const onKey = (e: React.KeyboardEvent) => {
    const last = options.length - 1
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault()
        show()
      }
      return
    }
    if (e.key === 'ArrowDown') setActive((i) => Math.min(last, i + 1))
    else if (e.key === 'ArrowUp') setActive((i) => Math.max(0, i - 1))
    else if (e.key === 'Home') setActive(0)
    else if (e.key === 'End') setActive(last)
    else if (e.key === 'Enter' || e.key === ' ') pick(active)
    else if (e.key === 'Escape' || e.key === 'Tab') close()
    else return
    if (e.key !== 'Tab') e.preventDefault()
  }

  return (
    <>
      <button
        ref={btn}
        type="button"
        role="combobox"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? uid : undefined}
        aria-activedescendant={open ? `${uid}-${active}` : undefined}
        onClick={() => (open ? close() : show())}
        onKeyDown={onKey}
        className={cx(
          inputCls,
          'inline-flex items-center justify-between gap-2 text-left hover:border-line-strong disabled:opacity-50',
          open && 'border-accent bg-surface',
          className
        )}
      >
        <span className="truncate">{options[selected]?.label}</span>
        <ChevronDown className={cx('size-4 shrink-0 text-muted transition-transform', open && 'rotate-180 text-accent')} />
      </button>
      {open &&
        box &&
        createPortal(
          <div
            ref={list}
            id={uid}
            role="listbox"
            aria-label={ariaLabel}
            data-select-popup=""
            style={{ position: 'fixed', left: box.left, width: box.width, top: box.top, bottom: box.bottom }}
            className="anim-pop z-[60] max-h-[280px] overflow-y-auto rounded-lg border border-line-strong bg-surface-2 p-1 shadow-2xl"
          >
            {options.map((o, i) => {
              const isSel = i === selected
              return (
                <div
                  key={o.value}
                  id={`${uid}-${i}`}
                  role="option"
                  aria-selected={isSel}
                  tabIndex={-1}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => pick(i)}
                  className={cx(
                    'flex cursor-pointer items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-[13px]',
                    i === active && 'bg-surface-3',
                    isSel ? 'font-medium text-accent' : 'text-fg'
                  )}
                >
                  <span className="truncate">{o.label}</span>
                  {isSel && <Check className="size-4 shrink-0" />}
                </div>
              )
            })}
          </div>,
          document.body
        )}
    </>
  )
}

/**
 * Text field with suggestions (replaces <input list> + <datalist>, whose popup Chromium draws in system blue).
 * Any text may be typed; the list only offers matches. Arrows move, Enter picks, Escape closes the list.
 */
export function Suggest({
  value,
  onChange,
  suggestions,
  className,
  placeholder
}: {
  value: string
  onChange: (v: string) => void
  suggestions: string[]
  className?: string
  placeholder?: string
}) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [box, setBox] = useState<{ left: number; width: number; top: number } | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const uid = useId()
  const q = value.trim().toLowerCase()
  const shown = suggestions.filter((s) => s.toLowerCase().includes(q) && s !== value).slice(0, 30)

  const show = () => {
    const r = input.current?.getBoundingClientRect()
    if (!r) return
    setBox({ left: r.left, width: r.width, top: r.bottom + 4 })
    setOpen(true)
  }
  const pick = (s: string) => {
    onChange(s)
    setOpen(false)
    setActive(-1)
  }
  useEffect(() => {
    if (!open) return
    const away = (e: Event) => {
      if (e.target !== input.current && !(e.target as HTMLElement).closest?.('[data-select-popup]')) setOpen(false)
    }
    document.addEventListener('mousedown', away)
    window.addEventListener('scroll', away, true)
    window.addEventListener('resize', away)
    return () => {
      document.removeEventListener('mousedown', away)
      window.removeEventListener('scroll', away, true)
      window.removeEventListener('resize', away)
    }
  }, [open])

  const list = open && box && shown.length > 0
  return (
    <>
      <input
        ref={input}
        className={className}
        value={value}
        placeholder={placeholder}
        role="combobox"
        aria-expanded={!!list}
        aria-controls={list ? uid : undefined}
        aria-autocomplete="list"
        aria-activedescendant={list && active >= 0 ? `${uid}-${active}` : undefined}
        onFocus={show}
        onChange={(e) => {
          onChange(e.target.value)
          setActive(-1)
          show()
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            if (!open) show()
            setActive((i) => (e.key === 'ArrowDown' ? Math.min(shown.length - 1, i + 1) : Math.max(0, i - 1)))
          } else if (e.key === 'Enter' && list && active >= 0 && shown[active] !== undefined) {
            e.preventDefault()
            pick(shown[active] as string)
          } else if (e.key === 'Escape' && open) {
            e.preventDefault()
            setOpen(false)
          }
        }}
      />
      {list &&
        createPortal(
          <div
            id={uid}
            role="listbox"
            data-select-popup=""
            style={{ position: 'fixed', left: box.left, width: box.width, top: box.top }}
            className="anim-pop z-[60] max-h-[240px] overflow-y-auto rounded-lg border border-line-strong bg-surface-2 p-1 shadow-2xl"
          >
            {shown.map((s, i) => (
              <div
                key={s}
                id={`${uid}-${i}`}
                role="option"
                aria-selected={i === active}
                tabIndex={-1}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => {
                  e.preventDefault() // keep the focus in the field
                  pick(s)
                }}
                className={cx('cursor-pointer truncate rounded-md px-2.5 py-1.5 font-mono text-[12.5px] text-fg', i === active && 'bg-surface-3')}
              >
                {s}
              </div>
            ))}
          </div>,
          document.body
        )}
    </>
  )
}

/** Open dialogs, innermost last: only the one on top reacts to Escape and Tab. */
const dialogStack: symbol[] = []
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'

export function Dialog({
  title,
  icon,
  onClose,
  children,
  footer,
  width = 'max-w-lg'
}: {
  title: string
  icon?: ReactNode
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  width?: string
}) {
  const { t } = useI18n()
  const ref = useRef<HTMLDivElement>(null)
  const titleId = useId()
  // The latest onClose without re-registering the keyboard handling on every render.
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })
  useEffect(() => {
    const box = ref.current
    const token = Symbol('dialog')
    dialogStack.push(token)
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null
    // Focus moves into the dialog (unless a field already took it with autoFocus) and comes back when it closes.
    if (box && !box.contains(document.activeElement)) {
      const body = box.querySelector<HTMLElement>('[data-dialog-body]')
      ;(body?.querySelector<HTMLElement>(FOCUSABLE) ?? box).focus()
    }
    const key = (e: KeyboardEvent) => {
      if (dialogStack[dialogStack.length - 1] !== token) return
      // An open dropdown list takes Escape first (it closes itself); the dialog stays.
      if (e.key === 'Escape' && document.querySelector('[data-select-popup]')) return
      if (e.key === 'Escape') {
        // Only the dialog on top closes, and nothing else listening for Escape reacts as well.
        e.preventDefault()
        e.stopPropagation()
        closeRef.current()
      } else if (e.key === 'Tab' && box) {
        const items = [...box.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null)
        const first = items[0]
        const last = items[items.length - 1]
        const active = document.activeElement
        const inside = box.contains(active)
        if (!first || !last) {
          e.preventDefault()
          box.focus()
        } else if (e.shiftKey && (active === first || !inside || active === box)) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && (active === last || !inside)) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    window.addEventListener('keydown', key, true)
    return () => {
      window.removeEventListener('keydown', key, true)
      dialogStack.splice(dialogStack.indexOf(token), 1)
      if (before?.isConnected) before.focus()
    }
  }, [])
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-6 anim-fade"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cx(
          'flex max-h-full w-full flex-col overflow-hidden rounded-xl border border-line-strong bg-surface shadow-2xl outline-none anim-pop',
          width
        )}
      >
        <div className="flex items-center gap-2 border-b border-line px-5 py-3.5">
          {icon}
          <h2 id={titleId} className="flex-1 text-[15px] font-semibold">
            {title}
          </h2>
          <IconButton title={t('common.close')} onClick={onClose}>
            <X className="size-4" />
          </IconButton>
        </div>
        <div data-dialog-body className="min-h-0 flex-1 overflow-auto px-5 py-4">
          {children}
        </div>
        {footer && <div className="flex justify-end gap-2 border-t border-line bg-surface-2/60 px-5 py-3">{footer}</div>}
      </div>
    </div>
  )
}

export function Callout({ tone, icon, children }: { tone: 'warn' | 'bad' | 'accent'; icon?: ReactNode; children: ReactNode }) {
  const t = { warn: 'border-warn/35 bg-warn/10', bad: 'border-bad/35 bg-bad/10', accent: 'border-accent/30 bg-accent/10' }[tone]
  return (
    <div className={cx('flex gap-2.5 rounded-lg border px-3 py-2.5 text-[13px]', t)}>
      {icon && <div className="mt-0.5 shrink-0">{icon}</div>}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}

/**
 * A bar across the top of the content, like the Windows InfoBar: a coloured edge, an icon, a title with its message,
 * buttons on the right and a close button when it can be dismissed.
 */
export function InfoBar({
  tone,
  title,
  children,
  actions,
  onClose
}: {
  tone: 'info' | 'ok' | 'warn' | 'bad'
  title: string
  children?: ReactNode
  actions?: ReactNode
  onClose?: () => void
}) {
  const { t } = useI18n()
  const look = {
    info: { cls: 'border-accent/40 bg-accent/10', bar: 'bg-accent', icon: <Info className="size-4 text-accent" /> },
    ok: { cls: 'border-ok/40 bg-ok/10', bar: 'bg-ok', icon: <CircleCheck className="size-4 text-ok" /> },
    warn: { cls: 'border-warn/40 bg-warn/10', bar: 'bg-warn', icon: <TriangleAlert className="size-4 text-warn" /> },
    bad: { cls: 'border-bad/40 bg-bad/10', bar: 'bg-bad', icon: <CircleX className="size-4 text-bad" /> }
  }[tone]
  return (
    <div
      role={tone === 'bad' ? 'alert' : 'status'}
      className={cx('relative flex items-center gap-3 overflow-hidden rounded-lg border py-2.5 pl-4 pr-2 text-[13px] anim-fade', look.cls)}
    >
      <span className={cx('absolute inset-y-0 left-0 w-1', look.bar)} />
      <span className="shrink-0">{look.icon}</span>
      <div className="min-w-0 flex-1">
        <span className="font-semibold">{title}</span>
        {children && <span className="ml-2 text-muted">{children}</span>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      {onClose && (
        <button
          type="button"
          title={t('common.close')}
          aria-label={t('common.close')}
          className="shrink-0 rounded p-1 text-muted hover:bg-surface-3 hover:text-fg"
          onClick={onClose}
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  )
}

/** A Windows-style on/off switch. */
export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cx(
        'relative inline-flex h-5 w-10 shrink-0 items-center rounded-full border transition-colors duration-150',
        checked ? 'border-transparent bg-accent' : 'border-fg/50 bg-transparent hover:bg-surface-3'
      )}
    >
      <span className={cx('absolute size-3 rounded-full transition-all duration-150', checked ? 'left-[22px] bg-accent-fg' : 'left-1 bg-fg/70')} />
    </button>
  )
}

export function Empty({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-14 text-center text-muted">
      <div className="opacity-70">{icon}</div>
      <div className="text-[14px] font-medium text-fg">{title}</div>
      {children && <div className="max-w-md text-[13px]">{children}</div>}
    </div>
  )
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-2 mt-1 flex items-center gap-2">
      <h3 className="flex-1 text-[13px] font-semibold uppercase tracking-wide text-muted">{children}</h3>
      {right}
    </div>
  )
}

export function Segmented<T extends string>({
  value,
  options,
  onChange
}: {
  value: T
  options: { value: T; label: ReactNode; title?: string }[]
  onChange: (v: T) => void
}) {
  return (
    <div className="inline-flex rounded-md border border-line bg-surface-2 p-0.5">
      {options.map((o) => (
        <button
          type="button"
          key={o.value}
          title={o.title}
          aria-label={o.title}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'inline-flex h-7 items-center gap-1 rounded px-2 text-[12.5px] transition-colors',
            value === o.value ? 'bg-surface text-fg shadow-sm' : 'text-muted hover:text-fg'
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** A shell command in its own box with a copy button. */
export function Cmd({ children }: { children: string }) {
  const { t } = useI18n()
  const [done, setDone] = useState(false)
  return (
    <div className="my-1.5 flex items-start gap-2 rounded-md border border-line bg-surface-2 py-1.5 pl-3 pr-1.5">
      <pre className="min-w-0 flex-1 select-text overflow-x-auto whitespace-pre-wrap break-all font-mono text-[12.5px] leading-relaxed">{children}</pre>
      <button
        type="button"
        title={t('common.copy')}
        aria-label={t('common.copy')}
        className="shrink-0 rounded p-1 text-muted hover:bg-surface hover:text-fg"
        onClick={() => {
          void navigator.clipboard.writeText(children)
          setDone(true)
          setTimeout(() => setDone(false), 1200)
        }}
      >
        {done ? <CircleCheck className="size-3.5 text-ok" /> : <Copy className="size-3.5" />}
      </button>
    </div>
  )
}
