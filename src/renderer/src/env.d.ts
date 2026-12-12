/// <reference types="vite/client" />
import type { SbxmApi } from '@shared/types'

declare global {
  interface Window {
    sbxm: SbxmApi
  }
}
