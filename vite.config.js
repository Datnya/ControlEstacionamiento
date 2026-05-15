import { defineConfig } from 'vite'

export default defineConfig({
  // Use relative paths for built assets on Electron, but absolute paths on Vercel
  base: process.env.VERCEL ? '/' : './'
})
