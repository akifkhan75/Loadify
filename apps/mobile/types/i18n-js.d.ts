declare module 'i18n-js' {
  export class I18n {
    translations: Record<string, any>;
    defaultLocale: string;
    locale: string;
    fallbacks: boolean;
    enableFallback: boolean;
    missingTranslationPrefix?: string;
    constructor(translations?: Record<string, any>);
    t(key: string, options?: any): string;
  }
  const i18n: I18n;
  export default i18n;
}