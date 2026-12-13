import 'dotenv/config';
import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { ViteDevServer } from 'vite';
import { appConfig } from './src/config/app-config.ts';

function parseCliServerArgs(argv: string[]): { port?: number; host?: string } {
  let port: number | undefined;
  let host: string | undefined;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? '';
    if (arg === '--port' || arg === '-p') {
      const next = Number.parseInt(argv[i + 1] ?? '', 10);
      if (Number.isFinite(next) && next > 0) {
        port = next;
      }
      i++;
    } else if (arg.startsWith('--port=')) {
      const next = Number.parseInt(arg.slice('--port='.length), 10);
      if (Number.isFinite(next) && next > 0) {
        port = next;
      }
    } else if (arg === '--host' || arg === '-H') {
      const next = argv[i + 1];
      if (next && !next.startsWith('-')) {
        host = next;
      }
      i++;
    } else if (arg.startsWith('--host=')) {
      const next = arg.slice('--host='.length);
      if (next) {
        host = next;
      }
    }
  }

  return { port, host };
}

async function startServer(): Promise<void> {
  const cliArgs = parseCliServerArgs(process.argv.slice(2));
  const listenPort = cliArgs.port ?? appConfig.port;
  const listenHost = cliArgs.host ?? '0.0.0.0';
  const isProd = appConfig.nodeEnv === 'production';

  const rootApp = express();
  rootApp.disable('x-powered-by');

  // Respond immediately to health checks while heavy modules and Vite finish warming up
  rootApp.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  let stopCleanupScheduler: (() => void) | null = null;
  let viteServer: ViteDevServer | null = null;

  const backendReady = import('./src/server/app.ts')
    .then(({ createPost2PdfApp }) => {
      const created = createPost2PdfApp({ config: appConfig });
      stopCleanupScheduler = () => created.cleanupScheduler.stop();
      return created.app;
    })
    .catch((err) => {
      console.error(
        'Failed to initialize backend application:',
        err instanceof Error ? err.message : 'Unknown error'
      );
      process.exit(1);
    });

  // Route API, SEO, and robot requests through the backend Express router once initialized
  rootApp.use((req, res, next) => {
    if (
      req.path.startsWith('/api/') ||
      req.path === '/robots.txt' ||
      req.path === '/sitemap.xml'
    ) {
      backendReady
        .then((apiApp) => {
          apiApp(req, res, next);
        })
        .catch(next);
      return;
    }
    next();
  });

  if (!isProd) {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const viteReady = import('vite')
      .then(({ createServer: createViteServer }) =>
        createViteServer({
          server: {
            middlewareMode: true,
            hmr: !disableHmr,
            ...(disableHmr ? { ws: false as const } : {}),
            allowedHosts: true as const,
          },
          appType: 'spa',
        })
      )
      .then((vite) => {
        viteServer = vite;
        return vite;
      })
      .catch((err) => {
        console.error(
          'Failed to initialize Vite middleware:',
          err instanceof Error ? err.message : 'Unknown error'
        );
        process.exit(1);
      });

    rootApp.use((req, res, next) => {
      viteReady
        .then((vite) => {
          vite.middlewares(req, res, next);
        })
        .catch(next);
    });
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    rootApp.use(express.static(distDir, { index: false }));

    rootApp.get('*', async (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        return next();
      }
      try {
        const indexHtml = await fs.readFile(path.join(distDir, 'index.html'), 'utf8');
        if (req.path === '/preview' || req.path === '/download') {
          res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        }
        res.status(200).type('text/html').send(indexHtml);
      } catch {
        res.status(500).send('Build output not found. Run npm run build first.');
      }
    });
  }

  const httpServer = rootApp.listen(listenPort, listenHost, () => {
    console.log(`Post2PDF server listening on http://${listenHost}:${listenPort}`);
  });

  httpServer.on('error', (err) => {
    console.error('Post2PDF server failed to bind:', err instanceof Error ? err.message : err);
    process.exit(1);
  });

  const shutdown = () => {
    stopCleanupScheduler?.();
    const closeVite = viteServer ? viteServer.close() : Promise.resolve();
    void closeVite.finally(() => {
      httpServer.close(() => {
        process.exit(0);
      });
      setTimeout(() => process.exit(0), 2000).unref();
    });
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start Post2PDF server:', err instanceof Error ? err.message : 'Unknown error');
  process.exit(1);
});
