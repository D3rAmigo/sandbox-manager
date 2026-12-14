import type { ReactNode } from 'react'
import { Rich, useI18n } from '../i18n'
import { Cmd } from './ui'

/** Install help for Linux, split into sections: Ubuntu, other distributions, KVM. */
export function LinuxInstallHelp() {
  const { t } = useI18n()
  return (
    <div className="space-y-3 text-[13px] font-normal text-fg/90">
      <Section title={t('linux.ubuntu.title')}>
        <p className="mb-1 text-muted">{t('linux.ubuntu.text')}</p>
        <Cmd>curl -fsSL https://get.docker.com | sudo REPO_ONLY=1 sh</Cmd>
        <Cmd>sudo apt update</Cmd>
        <Cmd>sudo apt install docker-sbx</Cmd>
      </Section>
      <Section title={t('linux.other.title')}>
        <p className="mb-1 text-muted">
          <Rich text={t('linux.other.text')} />
        </p>
        <Cmd>sudo apt install ./DockerSandboxes-linux-amd64-ubuntu2604.deb</Cmd>
        <p className="mt-1 text-muted">
          <Rich text={t('linux.other.note')} />
        </p>
      </Section>
      <Section title={t('linux.kvm.title')}>
        <p className="mb-1 text-muted">
          <Rich text={t('linux.kvm.text')} />
        </p>
      </Section>
      <p className="text-muted">{t('linux.done')}</p>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-1 text-[13.5px] font-semibold text-fg">{title}</h3>
      {children}
    </section>
  )
}
