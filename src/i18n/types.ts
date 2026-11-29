import 'i18next';
import type { LabTranslationResources } from '@/components/aslab/lab/i18nLab';
import type { TranslationResources } from './resources/id';

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    returnNull: false;
    resources: {
      translation: TranslationResources;
      lab: LabTranslationResources;
    };
  }
}
