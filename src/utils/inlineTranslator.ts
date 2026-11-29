import {loadLocalAiConfig, type LocalAiConfig, translateWithLocalAi} from './localAiClient';

export type InlineTranslationMode = 'auto' | 'online' | 'ai';

export interface WebTranslatorLink {
  id: 'google' | 'deepl' | 'bing' | 'reverso';
  label: string;
  url: string;
}

export interface InlineTranslationOutcome {
  method: 'ai-engine' | 'online-resource' | 'system-translator' | 'web-links';
  providerLabel?: string;
  translatedText?: string;
  sourceLanguage?: string;
  targetLanguageLabel: string;
  targetLangCode: string;
  note: string;
  links: WebTranslatorLink[];
}

const LANGUAGE_TO_ISO: Record<string, string> = {
  English: 'en',
  Spanish: 'es',
  French: 'fr',
  German: 'de',
  Persian: 'fa',
  Japanese: 'ja',
  Chinese: 'zh',
  Arabic: 'ar',
  Portuguese: 'pt',
  Korean: 'ko',
  Italian: 'it',
  Russian: 'ru',
  Turkish: 'tr',
  Hindi: 'hi',
};

export function resolveTranslatorLanguageCode(languageLabel: string): string {
  return LANGUAGE_TO_ISO[languageLabel] || 'es';
}

export function buildWebTranslatorLinks(
  rawText: string,
  targetLanguageLabel: string,
): WebTranslatorLink[] {
  const code = resolveTranslatorLanguageCode(targetLanguageLabel);
  const clipped = (rawText || '').trim().slice(0, 1800);

  const googleUrl = new URL('https://translate.google.com/');
  googleUrl.searchParams.set('sl', 'auto');
  googleUrl.searchParams.set('tl', code);
  googleUrl.searchParams.set('text', clipped);
  googleUrl.searchParams.set('op', 'translate');

  const deeplCode = code === 'zh' ? 'zh-hans' : code === 'pt' ? 'pt-pt' : code;
  const deeplUrl = new URL('https://www.deepl.com/translator');
  deeplUrl.hash = `#auto/${encodeURIComponent(deeplCode)}/${encodeURIComponent(clipped)}`;

  const bingUrl = new URL('https://www.bing.com/translator');
  bingUrl.searchParams.set('from', 'auto');
  bingUrl.searchParams.set('to', code === 'zh' ? 'zh-Hans' : code);
  bingUrl.searchParams.set('text', clipped);

  const reversoUrl = new URL('https://www.reverso.net/text-translation');
  reversoUrl.hash = `#sl=auto&tl=${encodeURIComponent(code)}&text=${encodeURIComponent(clipped.slice(0, 900))}`;

  return [
    {id: 'google', label: 'Open in Google Translate', url: googleUrl.toString()},
    {id: 'deepl', label: 'Open in DeepL Translator', url: deeplUrl.toString()},
    {id: 'bing', label: 'Open in Bing Translator', url: bingUrl.toString()},
    {id: 'reverso', label: 'Open in Reverso Context', url: reversoUrl.toString()},
  ];
}

interface BrowserTranslatorInstance {
  translate(input: string): Promise<string>;
  destroy?: () => void;
}

interface BrowserTranslatorApi {
  availability?: (opts: {sourceLanguage: string; targetLanguage: string}) => Promise<string>;
  create(opts: {sourceLanguage: string; targetLanguage: string}): Promise<BrowserTranslatorInstance>;
}

export function isSystemTranslatorAvailable(): boolean {
  const g = globalThis as unknown as {Translator?: BrowserTranslatorApi};
  return Boolean(g.Translator && typeof g.Translator.create === 'function');
}

async function tryBrowserOnDeviceTranslator(
  clipped: string,
  targetLangCode: string,
  sourceLangCode: string,
): Promise<{translatedText: string; sourceLanguage: string} | null> {
  const g = globalThis as unknown as {Translator?: BrowserTranslatorApi};
  if (!g.Translator || typeof g.Translator.create !== 'function') return null;

  const src = sourceLangCode === targetLangCode ? 'en' : sourceLangCode;
  const withTimeout = <T,>(promise: Promise<T>, ms: number): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Translator timeout')), ms);
      promise.then(
        (val) => {
          clearTimeout(timer);
          resolve(val);
        },
        (err) => {
          clearTimeout(timer);
          reject(err);
        },
      );
    });

  try {
    if (typeof g.Translator.availability === 'function') {
      const status = await withTimeout(
        g.Translator.availability({sourceLanguage: src, targetLanguage: targetLangCode}),
        500,
      );
      if (status !== 'available' && status !== 'readily' && status !== 'yes') {
        return null;
      }
    }
    const translator = await withTimeout(
      g.Translator.create({sourceLanguage: src, targetLanguage: targetLangCode}),
      2000,
    );
    try {
      const translatedText = await withTimeout(translator.translate(clipped), 2000);
      if (translatedText && translatedText.trim()) {
        return {translatedText: translatedText.trim(), sourceLanguage: src.toUpperCase()};
      }
    } finally {
      translator.destroy?.();
    }
  } catch {
    return null;
  }
  return null;
}

async function tryOnlineWebResourceTranslate(
  clipped: string,
  targetLangCode: string,
  targetLanguageLabel: string,
): Promise<{translatedText: string; sourceLanguage: string; providerLabel: string} | null> {
  try {
    const res = await fetch('/api/translate/web', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        text: clipped,
        targetCode: targetLangCode,
        targetLanguage: targetLanguageLabel,
      }),
      signal: AbortSignal.timeout(9000),
    });
    const raw = await res.text();
    if (!res.ok || !raw.trim() || raw.trim().startsWith('<')) return null;
    const data = JSON.parse(raw) as {
      available?: boolean;
      translatedText?: string;
      detectedLanguage?: string;
      providerUsed?: string;
    };
    if (data.available !== false && typeof data.translatedText === 'string' && data.translatedText.trim()) {
      return {
        translatedText: data.translatedText.trim(),
        sourceLanguage: (data.detectedLanguage || 'AUTO').toUpperCase(),
        providerLabel: data.providerUsed || 'Google Translate (Online)',
      };
    }
  } catch {
    return null;
  }
  return null;
}

export async function translateInSite(params: {
  rawText: string;
  targetLanguageLabel: string;
  sourceLangCode?: string;
  mode?: InlineTranslationMode;
  aiConfig?: LocalAiConfig;
  contextTitle?: string;
  isOnline?: boolean;
}): Promise<InlineTranslationOutcome> {
  const {
    rawText,
    targetLanguageLabel,
    sourceLangCode = 'en',
    mode = 'auto',
    aiConfig,
    contextTitle,
    isOnline = true,
  } = params;

  const clipped = (rawText || '').trim().slice(0, 2800);
  const targetLangCode = resolveTranslatorLanguageCode(targetLanguageLabel);
  const links = buildWebTranslatorLinks(clipped, targetLanguageLabel);

  if (!clipped) {
    return {
      method: 'web-links',
      targetLanguageLabel,
      targetLangCode,
      note: 'Select a passage in the document or paste text above to translate.',
      links,
    };
  }

  const resolvedAiConfig = aiConfig || loadLocalAiConfig();
  const isLocalAi = resolvedAiConfig.provider !== 'gemini';
  const errors: string[] = [];

  const runAiTranslation = async (): Promise<InlineTranslationOutcome | null> => {
    if (!isLocalAi && !isOnline) {
      errors.push('Cloud Gemini is offline.');
      return null;
    }
    try {
      const aiRes = await translateWithLocalAi(resolvedAiConfig, {
        text: clipped,
        targetLanguage: targetLanguageLabel,
        contextTitle,
      });
      return {
        method: 'ai-engine',
        providerLabel: aiRes.providerLabel,
        translatedText: aiRes.translatedText,
        sourceLanguage: aiRes.detectedLanguage,
        targetLanguageLabel,
        targetLangCode,
        note: `Translated in-site using ${aiRes.providerLabel}.`,
        links,
      };
    } catch (err) {
      errors.push(err instanceof Error ? err.message : 'AI translation unavailable.');
      return null;
    }
  };

  const runOnlineTranslation = async (): Promise<InlineTranslationOutcome | null> => {
    if (!isOnline) {
      errors.push('Online web translation requires an internet connection.');
      return null;
    }
    const webRes = await tryOnlineWebResourceTranslate(clipped, targetLangCode, targetLanguageLabel);
    if (!webRes) {
      errors.push('Online translation resources did not respond.');
      return null;
    }
    return {
      method: 'online-resource',
      providerLabel: webRes.providerLabel,
      translatedText: webRes.translatedText,
      sourceLanguage: webRes.sourceLanguage,
      targetLanguageLabel,
      targetLangCode,
      note: `Translated in-site via ${webRes.providerLabel}.`,
      links,
    };
  };

  if (mode === 'ai') {
    const aiOutcome = await runAiTranslation();
    if (aiOutcome) return aiOutcome;
    const onlineFallback = await runOnlineTranslation();
    if (onlineFallback) return onlineFallback;
  } else if (mode === 'online') {
    const onlineOutcome = await runOnlineTranslation();
    if (onlineOutcome) return onlineOutcome;
    const aiFallback = await runAiTranslation();
    if (aiFallback) return aiFallback;
  } else {
    // Auto: prefer configured local AI if active & chosen, otherwise fast Online Resource (Google Translate / MyMemory) -> AI Engine -> Browser On-Device
    if (isLocalAi) {
      const localFirst = await runAiTranslation();
      if (localFirst) return localFirst;
    }
    const onlineOutcome = await runOnlineTranslation();
    if (onlineOutcome) return onlineOutcome;
    if (!isLocalAi) {
      const cloudAiFallback = await runAiTranslation();
      if (cloudAiFallback) return cloudAiFallback;
    }
  }

  // Browser on-device Translator API check (fast non-blocking fallback)
  const deviceRes = await tryBrowserOnDeviceTranslator(clipped, targetLangCode, sourceLangCode);
  if (deviceRes) {
    return {
      method: 'system-translator',
      providerLabel: 'On-Device Browser Engine',
      translatedText: deviceRes.translatedText,
      sourceLanguage: deviceRes.sourceLanguage,
      targetLanguageLabel,
      targetLangCode,
      note: 'Translated on-device by your browser.',
      links,
    };
  }

  return {
    method: 'web-links',
    targetLanguageLabel,
    targetLangCode,
    note:
      errors.length > 0
        ? `${errors[0]} Use the direct web translator links below to open in a browser tab.`
        : 'Direct web translation links ready below.',
    links,
  };
}

/** Backwards-compatible wrapper used by tests and legacy callers. */
export async function translateWithSystemOrWeb(
  rawText: string,
  targetLanguageLabel: string,
  sourceLangCode = 'en',
): Promise<InlineTranslationOutcome> {
  return translateInSite({
    rawText,
    targetLanguageLabel,
    sourceLangCode,
    mode: 'auto',
    isOnline: true,
  });
}
