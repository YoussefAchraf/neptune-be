/**
 * LAYER    interface/presenters/terminal
 * ROLE     Texts of the terminal version (task 028) in French (product default, task 001) and English, with
 *          {placeholder} interpolation and _one / _other plurals (same key style as the web locales).
 * RULES    The two JSON files keep the same keys (unit test). Accented text lives in the JSON files only.
 */
import en from './text/en.json';
import fr from './text/fr.json';

export const TERMINAL_LANGS = ['fr', 'en'] as const;
export type TerminalLang = (typeof TERMINAL_LANGS)[number];

type Dictionary = typeof fr;
export type TextKey = { [K in keyof Dictionary]: Dictionary[K] extends string ? K : never }[keyof Dictionary];
type Vars = Record<string, string | number>;

const DICTIONARIES: Record<TerminalLang, Dictionary> = { fr, en };

export interface ITranslator {
  lang: TerminalLang;
  t(key: TextKey, vars?: Vars): string;
  /** Plural form: `${key}_one` or `${key}_other` chosen by vars.count. */
  plural(key: string, count: number, vars?: Vars): string;
  days: readonly string[];
  compass: readonly string[];
}

function interpolate(template: string, vars: Vars = {}): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in vars ? String(vars[name]) : match));
}

export function translator(lang: TerminalLang): ITranslator {
  const dictionary = DICTIONARIES[lang];
  const strings = dictionary as unknown as Record<string, unknown>;
  return {
    lang,
    t: (key, vars) => interpolate(dictionary[key], vars),
    plural: (key, count, vars = {}) => {
      const form = strings[`${key}_${count === 1 ? 'one' : 'other'}`];
      return interpolate(typeof form === 'string' ? form : key, { ...vars, count });
    },
    days: dictionary.days,
    compass: dictionary.compass,
  };
}

/** Keys of each dictionary, for the parity test. */
export function dictionaryKeys(lang: TerminalLang): string[] {
  return Object.keys(DICTIONARIES[lang]).sort();
}
