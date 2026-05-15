import { defineConfig } from 'vite'

export default defineConfig({
  // Use relative paths for built assets so Electron can load them from file://
  base: './'
})
