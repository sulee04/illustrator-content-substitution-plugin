import { en, type MessageKey, type Messages } from './en';
import { ko } from './ko';

export type { MessageKey, Messages };
export type SupportedLang = 'en' | 'ko';

declare const __PLUGIN_LANG__: string | undefined;

const PACKS: Record<SupportedLang, Messages> = {
  en,
  ko,
};

function resolveLang(): SupportedLang {
  const configured = typeof __PLUGIN_LANG__ === 'string' ? __PLUGIN_LANG__.toLowerCase() : 'en';
  return configured === 'ko' ? 'ko' : 'en';
}

export const currentLang: SupportedLang = resolveLang();
const activeMessages: Messages = PACKS[currentLang];

export function t(key: MessageKey, params?: Record<string, string | number>): string {
  let text = activeMessages[key] ?? en[key];
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
    }
  }
  return text;
}
