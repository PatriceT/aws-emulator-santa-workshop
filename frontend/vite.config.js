// Le navigateur ne parle qu'à Vite. Vite relaie vers l'émulateur, dont il connaît le certificat :
//   /api     -> API Gateway émulée (adresse écrite par scripts/test-emulateur.sh dans .atelier.env)
//   /cognito -> point d'entrée Cognito de l'émulateur (connexion des lutins)
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import https from 'node:https'
import os from 'node:os'
import path from 'node:path'

const racine = path.resolve(__dirname, '..')
const config = {}
try {
  for (const ligne of fs.readFileSync(path.join(racine, '.atelier.env'), 'utf8').split('\n')) {
    const m = ligne.match(/^([A-Z_]+)=(.*)$/)
    if (m) config[m[1]] = m[2].trim()
  }
} catch { console.warn('.atelier.env absent : lance d\'abord scripts/test-emulateur.sh') }

const port = process.env.EMULATOR_PORT || '9297'
const caPath = process.env.AWS_CA_BUNDLE || path.join(os.homedir(), '.aws/emulator', port, 'ca.pem')
const agent = fs.existsSync(caPath) ? new https.Agent({ ca: fs.readFileSync(caPath) }) : undefined
const directCible = (config.ATELIER_DIRECT_URL || 'wss://127.0.0.1:1/direct').replace(/\/direct$/, '')
// Le certificat de l'émulateur ne vaut que pour 127.0.0.1 : vers AWS, on garde les autorités habituelles.
const agentPour = (cible) => (/^(https|wss):\/\/127\.0\.0\.1[:/]/.test(cible) ? agent : undefined)
const local = /127\.0\.0\.1/.test(config.ATELIER_API_URL || '127.0.0.1')
const relais = (cible, prefixe) => ({
  target: cible, changeOrigin: true, secure: true, agent: agentPour(cible),
  rewrite: (p) => p.replace(new RegExp('^' + prefixe), '') || '/',
})

export default defineConfig({
  plugins: [react()],
  define: { __COGNITO_CLIENT_ID__: JSON.stringify(config.COGNITO_CLIENT_ID || '') },
  server: {
    port: 5173,
    proxy: {
      '/api': relais(config.ATELIER_API_URL || 'https://127.0.0.1:1', '/api'),
      '/cognito': relais(config.COGNITO_URL || `https://127.0.0.1:${port}`, '/cognito'),
      // suivi en direct : l'étape de l'API WebSocket s'appelle « direct », le chemin reste le même
      // L'émulateur refuse une connexion WebSocket dont l'en-tête Origin n'est pas le sien
      // (protection locale, AWS ne le fait pas) : le relais présente donc l'origine de l'émulateur.
      '/direct': {
        target: directCible, ws: true, changeOrigin: true, secure: true, agent: agentPour(directCible),
        // l'en-tête Origin n'est réécrit que pour l'émulateur
        configure: (proxy) => local && proxy.on('proxyReqWs', (req) => req.setHeader('origin', directCible.replace(/^wss/, 'https'))),
      },
    },
  },
})
