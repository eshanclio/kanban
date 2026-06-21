import { createApp } from "vue"
import "./assets/index.css"
import App from "./App.vue"
import { router } from "./router"
import { setupI18n } from "./i18n"

async function bootstrap() {
	const i18n = await setupI18n()
	createApp(App).use(i18n).use(router).mount("#app")
}

bootstrap()
