import { isUpdateCheckFailure } from '@shared/setup'
import type { AppInfo } from '@shared/types'
import { Compass, ExternalLink, FileText, Monitor, Moon, RotateCcw, Scale, Sun } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import { type LangSetting, useI18n } from '../i18n'
import { type LookSetting, POLL_CHOICES, TERM_FONT, useStore } from '../store'
import { api } from '../util'
import { useDialogs } from './dialogs'
import { LicensesDialog, OWN_LICENSE } from './Licenses'
import { SBX_DOCS } from './Setup'
import { Badge, Button, Card, SectionTitle, Segmented, Switch } from './ui'

export function LanguagePicker() {
  const { setting, setSetting, systemLang, t } = useI18n()
  return (
    <Segmented<LangSetting>
      value={setting}
      onChange={setSetting}
      options={[
        { value: 'system', label: t('settings.langSystem', { lang: systemLang === 'de' ? t('lang.de') : t('lang.en') }) },
        { value: 'de', label: t('lang.de') },
        { value: 'en', label: t('lang.en') }
      ]}
    />
  )
}

export function ThemePicker() {
  const { theme, setTheme } = useStore()
  const { t } = useI18n()
  return (
    <Segmented
      value={theme}
      onChange={setTheme}
      options={[
        {
          value: 'system',
          label: (
            <>
              <Monitor className="size-3.5" /> {t('settings.system')}
            </>
          )
        },
        {
          value: 'dark',
          label: (
            <>
              <Moon className="size-3.5" /> {t('settings.dark')}
            </>
          )
        },
        {
          value: 'light',
          label: (
            <>
              <Sun className="size-3.5" /> {t('settings.light')}
            </>
          )
        }
      ]}
    />
  )
}

/** An on/off option: a switch in the Windows 11 look, a checkbox in the classic look. */
function Toggle({ checked, onChange, hint }: { checked: boolean; onChange: (v: boolean) => void; hint: string }) {
  const { look } = useStore()
  if (look === 'windows11')
    return (
      <div className="flex items-start gap-3">
        <Switch checked={checked} onChange={onChange} label={hint} />
        <span className="text-muted">{hint}</span>
      </div>
    )
  return (
    <label className="flex items-start gap-3">
      <input type="checkbox" className="mt-0.5" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="text-muted">{hint}</span>
    </label>
  )
}

export function LookPicker() {
  const { look, setLook, mica } = useStore()
  const { t } = useI18n()
  return (
    <div className="space-y-1.5">
      <Segmented<LookSetting>
        value={look}
        onChange={setLook}
        options={[
          { value: 'classic', label: t('settings.lookClassic') },
          { value: 'windows11', label: t('settings.lookWin11') }
        ]}
      />
      <div className="text-muted">
        {look === 'classic' ? t('settings.lookClassicHint') : mica ? t('settings.lookWin11Hint') : t('settings.lookWin11NoMica')}
      </div>
    </div>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-4 border-t border-line px-4 py-3 first:border-t-0">
      <div className="w-48 shrink-0 text-[13px] font-medium">{label}</div>
      <div className="min-w-0 flex-1 text-[13px]">{children}</div>
    </div>
  )
}

export function SettingsPage() {
  const { openGuide, setup, appUpdatesOn, setAppUpdatesOn, notifyOn, setNotifyOn, notify, autoRepairOn, setAutoRepairOn } = useStore()
  const { setLook, badgeOn, setBadgeOn, setTheme, pollSeconds, setPollSeconds, termFont, setTermFont, termTheme, setTermTheme } = useStore()
  const { t, setSetting } = useI18n()
  const dialogs = useDialogs()
  // Back to what a fresh install has. Sandboxes, protection marks and the first-start guide stay as they are.
  const resetSettings = () =>
    dialogs.open({
      kind: 'confirm',
      title: t('settings.resetTitle'),
      body: <div className="text-[13px]">{t('settings.resetBody')}</div>,
      confirmLabel: t('settings.reset'),
      onConfirm: () => {
        setSetting('system')
        setTheme('dark')
        setLook('classic')
        setPollSeconds(4)
        setTermFont(TERM_FONT.default)
        setTermTheme('dark')
        setNotifyOn(true)
        setBadgeOn(false)
        setAutoRepairOn(false)
        setAppUpdatesOn(true)
      }
    })
  const [info, setInfo] = useState<AppInfo | null>(null)
  const [licenses, setLicenses] = useState<string | null>(null)
  useEffect(() => {
    void api.appInfo().then(setInfo)
  }, [])
  const versionCheck = setup?.checks.find((c) => c.id === 'binary-version' || c.name === 'Binary version')
  const sbxVersion = versionCheck && isUpdateCheckFailure(versionCheck) ? t('settings.sbxVersionUnchecked') : versionCheck?.message

  return (
    <div className="h-full overflow-auto [scrollbar-gutter:stable]">
      <div className="page-x space-y-6 py-5">
        <div>
          <h1 className="text-[22px] font-semibold">{t('settings.title')}</h1>
          <div className="text-[12.5px] text-muted">{t('settings.subtitle')}</div>
        </div>
        <Card className="overflow-hidden">
          <Row label={t('settings.language')}>
            <LanguagePicker />
          </Row>
          <Row label={t('settings.theme')}>
            <ThemePicker />
          </Row>
          <Row label={t('settings.look')}>
            <LookPicker />
          </Row>
          <Row label={t('settings.poll')}>
            <div className="flex flex-wrap items-center gap-3">
              <Segmented
                value={String(pollSeconds)}
                onChange={(v) => setPollSeconds(Number(v))}
                options={POLL_CHOICES.map((n) => ({ value: String(n), label: t('settings.seconds', { n }) }))}
              />
              <span className="text-muted">{t('settings.pollHint')}</span>
            </div>
          </Row>
          <Row label={t('settings.termTheme')}>
            <div className="flex flex-wrap items-center gap-3">
              <Segmented
                value={termTheme}
                onChange={setTermTheme}
                options={[
                  { value: 'dark', label: t('settings.dark') },
                  { value: 'light', label: t('settings.light') },
                  { value: 'app', label: t('settings.termFollow') }
                ]}
              />
              <span className="text-muted">{t('settings.termFont', { n: termFont })}</span>
            </div>
          </Row>
          <Row label={t('settings.appUpdates')}>
            <Toggle checked={appUpdatesOn} onChange={setAppUpdatesOn} hint={t('settings.appUpdatesHint')} />
          </Row>
          <Row label={t('settings.notify')}>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex-1">
                <Toggle checked={notifyOn} onChange={setNotifyOn} hint={t('settings.notifyHint')} />
              </div>
              <Button size="sm" disabled={!notifyOn} onClick={() => notify({ title: t('settings.notifyTestTitle'), body: t('settings.notifyTestBody') }, true)}>
                {t('settings.notifyTest')}
              </Button>
            </div>
          </Row>
          <Row label={t('settings.badge')}>
            <Toggle checked={badgeOn} onChange={setBadgeOn} hint={t('settings.badgeHint')} />
          </Row>
          <Row label={t('settings.resetRow')}>
            <div className="flex flex-wrap items-center gap-3">
              <Button size="sm" icon={<RotateCcw className="size-3.5" />} onClick={resetSettings}>
                {t('settings.reset')}
              </Button>
              <span className="text-muted">{t('settings.resetHint')}</span>
            </div>
          </Row>
        </Card>

        <div>
          <SectionTitle>{t('settings.guide')}</SectionTitle>
          <Card className="flex items-center gap-4 p-4">
            <div className="flex-1 text-[13px] text-muted">{t('settings.guideHint')}</div>
            <Button variant="primary" icon={<Compass className="size-4" />} onClick={() => openGuide(0)}>
              {t('settings.guideStart')}
            </Button>
          </Card>
        </div>

        <div>
          <SectionTitle>{t('settings.sbx')}</SectionTitle>
          <Card className="overflow-hidden">
            <Row label={t('settings.sbxPath')}>
              <span className="selectable font-mono text-[12px] break-all">{info?.sbxPath ?? '–'}</span>
            </Row>
            <Row label={t('settings.sbxVersion')}>{sbxVersion ?? '–'}</Row>
            {info?.platform === 'win32' && (
              <Row label={t('settings.autoRepair')}>
                <Toggle checked={autoRepairOn} onChange={setAutoRepairOn} hint={t('settings.autoRepairHint')} />
              </Row>
            )}
            <Row label={t('settings.cloud')}>
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Badge>{t('settings.cloudBadge')}</Badge>
                </div>
                <div className="text-muted">{t('settings.cloudHint')}</div>
                <Button size="sm" variant="ghost" icon={<ExternalLink className="size-3.5" />} onClick={() => api.openExternal(SBX_DOCS)}>
                  {t('settings.cloudDocs')}
                </Button>
              </div>
            </Row>
          </Card>
        </div>

        <div>
          <SectionTitle>{t('settings.about')}</SectionTitle>
          <Card className="space-y-3 p-4 text-[13px]">
            <div className="font-semibold">{t('app.name')}</div>
            {info && <div className="text-muted">{t('settings.version', { version: info.version, electron: info.electron })}</div>}
            <div>{t('settings.license')}</div>
            <div className="text-[12.5px] text-muted">{t('settings.disclaimer')}</div>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" icon={<Scale className="size-3.5" />} onClick={() => setLicenses(OWN_LICENSE)}>
                {t('settings.ownLicense')}
              </Button>
              <Button size="sm" icon={<FileText className="size-3.5" />} disabled={!info?.noticesAvailable} onClick={() => setLicenses('')}>
                {t('settings.notices')}
              </Button>
              {info && !info.noticesAvailable && <span className="text-[12px] text-muted">{t('settings.noticesMissing')}</span>}
            </div>
          </Card>
        </div>
      </div>
      {licenses !== null && <LicensesDialog initial={licenses} onClose={() => setLicenses(null)} />}
    </div>
  )
}
