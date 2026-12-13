import type { AppInfo } from '@shared/types'
import { Compass, ExternalLink, FileText, Moon, Scale, Sun } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import { type LangSetting, useI18n } from '../i18n'
import { useStore } from '../store'
import { api } from '../util'
import { LicensesDialog, OWN_LICENSE } from './Licenses'
import { SBX_DOCS } from './Setup'
import { Badge, Button, Card, SectionTitle, Segmented } from './ui'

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
  const { t } = useI18n()
  const [info, setInfo] = useState<AppInfo | null>(null)
  const [licenses, setLicenses] = useState<string | null>(null)
  useEffect(() => {
    void api.appInfo().then(setInfo)
  }, [])
  const sbxVersion = setup?.checks.find((c) => c.id === 'binary-version' || c.name === 'Binary version')?.message

  return (
    <div className="flex h-full flex-col">
      <div className="px-6 pb-4 pt-5">
        <h1 className="text-[22px] font-semibold">{t('settings.title')}</h1>
        <div className="text-[12.5px] text-muted">{t('settings.subtitle')}</div>
      </div>
      <div className="min-h-0 max-w-4xl flex-1 space-y-6 overflow-auto px-6 pb-6">
        <Card className="overflow-hidden">
          <Row label={t('settings.language')}>
            <LanguagePicker />
          </Row>
          <Row label={t('settings.theme')}>
            <ThemePicker />
          </Row>
          <Row label={t('settings.appUpdates')}>
            <label className="flex items-start gap-2.5">
              <input type="checkbox" className="mt-0.5" checked={appUpdatesOn} onChange={(e) => setAppUpdatesOn(e.target.checked)} />
              <span className="text-muted">{t('settings.appUpdatesHint')}</span>
            </label>
          </Row>
          <Row label={t('settings.notify')}>
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex flex-1 items-start gap-2.5">
                <input type="checkbox" className="mt-0.5" checked={notifyOn} onChange={(e) => setNotifyOn(e.target.checked)} />
                <span className="text-muted">{t('settings.notifyHint')}</span>
              </label>
              <Button size="sm" disabled={!notifyOn} onClick={() => notify({ title: t('settings.notifyTestTitle'), body: t('settings.notifyTestBody') }, true)}>
                {t('settings.notifyTest')}
              </Button>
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
                <label className="flex items-start gap-2.5">
                  <input type="checkbox" className="mt-0.5" checked={autoRepairOn} onChange={(e) => setAutoRepairOn(e.target.checked)} />
                  <span className="text-muted">{t('settings.autoRepairHint')}</span>
                </label>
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
