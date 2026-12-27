import { defineConfig, loadEnv } from 'vite'
import { resolve } from 'node:path'

export default defineConfig(({ mode }) => ({
  build: { rollupOptions: { input: { home: resolve('index.html'), studio: resolve('studio.html') } } },
  plugins: [{
    name: 'local-gallery', apply: 'serve',
    configureServer(server) {
      const vars = loadEnv(mode,process.cwd(),'')
      for (const k of ['ADMIN_PASSWORD','BLOB_READ_WRITE_TOKEN']) if (vars[k]) process.env[k] = vars[k]
      server.middlewares.use(async (req,res,next) => {
        if (req.url === '/studio') req.url = '/studio.html'
        if (req.url.split('?')[0] !== '/api/gallery') return next()
        try {
          let body = ''
          for await (const part of req) { body += part; if (body.length>8096) {res.writeHead(413);return res.end()} }
          req.body = body ? JSON.parse(body) : null
          const {default: handler} = await import('./api/gallery.js')
          await handler(req,res)
        } catch { res.writeHead(400);res.end() }
      })
    }
  }]
}))
