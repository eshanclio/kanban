import { config } from "@vue/test-utils"
import { i18n, setLocale } from "@/i18n"

// Make English available + active before any component renders.
await setLocale("en")

// config.global.plugins is a required array; push so we don't clobber it.
config.global.plugins.push(i18n)
