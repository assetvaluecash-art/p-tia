import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
 
export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 4200,
    allowedHosts: [
      'pulse-dev.mavericsystems.lan',
      'pulse-test.mavericsystems.lan',
      'qibauidev'
    ]
  }
})