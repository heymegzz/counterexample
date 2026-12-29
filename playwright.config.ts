import {defineConfig} from '@playwright/test'
const baseURL=process.env.CE_BASE_URL||'http://127.0.0.1:4173'
export default defineConfig({
 testDir:'./tests/e2e',workers:1,timeout:65000,
 expect:{timeout:25000},
 use:{baseURL,channel:process.env.CI?'chromium':'chrome',acceptDownloads:true,trace:'retain-on-failure'},
 webServer:process.env.CE_BASE_URL?undefined:{command:'npx vite preview --host 127.0.0.1 --port 4173',url:baseURL,reuseExistingServer:false}
})
