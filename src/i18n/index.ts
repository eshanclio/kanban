import { nextTick } from "vue"
import { createI18n } from "vue-i18n"

export const SUPPORTED_LOCALES = ["en", "de"] as const
export type Locale = (typeof SUPPORTED_LOCALES)[number]
export const DEFAULT_LOCALE: Locale = "en"

const STORAGE_KEY = "locale"

export const i18n = createI18n({
	legacy: false,
	locale: DEFAULT_LOCALE,
	fallbackLocale: DEFAULT_LOCALE,
	messages: {},
})

function isSupported(value: string | null | undefined): value is Locale {
	return !!value && (SUPPORTED_LOCALES as readonly string[]).includes(value)
}

export function detectLocale(): Locale {
	const stored = localStorage.getItem(STORAGE_KEY)
	if (isSupported(stored)) return stored
	const base = (navigator.language ?? "").toLowerCase().split("-")[0]
	if (isSupported(base)) return base
	return DEFAULT_LOCALE
}

const loaded = new Set<Locale>()

export async function loadLocaleMessages(locale: Locale): Promise<void> {
	if (loaded.has(locale)) return
	const messages = await import(`./locales/${locale}.json`)
	i18n.global.setLocaleMessage(locale, messages.default)
	loaded.add(locale)
	await nextTick()
}

export async function setLocale(locale: Locale): Promise<void> {
	await loadLocaleMessages(DEFAULT_LOCALE)
	if (locale !== DEFAULT_LOCALE) await loadLocaleMessages(locale)
	i18n.global.locale.value = locale
	localStorage.setItem(STORAGE_KEY, locale)
	document.documentElement.lang = locale
}

export async function setupI18n(): Promise<typeof i18n> {
	await setLocale(detectLocale())
	return i18n
}
