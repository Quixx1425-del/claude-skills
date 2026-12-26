import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

// The build is one self-contained index.html that runs without a server.
export default defineConfig({
  plugins: [react(), viteSingleFile()],
  server: { host: true },
})
