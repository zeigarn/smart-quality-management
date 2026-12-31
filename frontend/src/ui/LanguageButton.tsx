import { language, languages, setLanguage, type Language } from '../language'

/** Offers the other language under its own name, so the one who needs it can read it. */
export function LanguageButton() {
  const others = (Object.keys(languages) as Language[]).filter((l) => l !== language)
  return others.map((other) => (
    <button
      key={other}
      type="button"
      lang={other}
      className="min-h-11 font-medium underline decoration-field underline-offset-4 hover:decoration-current"
      onClick={() => setLanguage(other)}
    >
      {languages[other]}
    </button>
  ))
}
