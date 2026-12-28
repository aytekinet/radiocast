import type { VercelRequest, VercelResponse } from '@vercel/node';
import { app } from './serverApp';

export default function handler(req: VercelRequest, res: VercelResponse) {
  const rawUrl = req.url || '/';

  const forwardedUri = req.headers['x-forwarded-uri'] as string | undefined;
  const invokePath = (req.headers['x-invoke-path'] as string) || (req.headers['x-matched-path'] as string);
  const origUrl = (req as any).originalUrl as string | undefined;

  let targetUrl = rawUrl;

  if (forwardedUri && forwardedUri.startsWith('/api')) {
    targetUrl = forwardedUri;
  } else if (origUrl && origUrl.startsWith('/api') && !origUrl.includes('/api/index')) {
    targetUrl = origUrl;
  } else if (invokePath && invokePath.startsWith('/api') && !invokePath.includes('index')) {
    const queryIdx = rawUrl.indexOf('?');
    const queryString = queryIdx !== -1 ? rawUrl.slice(queryIdx) : '';
    targetUrl = invokePath.includes('?') ? invokePath : invokePath + queryString;
  }

  // Strip any accidental /api/index.ts, /api/index.cjs, or /api/index prefix
  if (targetUrl.startsWith('/api/index')) {
    const queryIdx = targetUrl.indexOf('?');
    const query = queryIdx !== -1 ? targetUrl.slice(queryIdx) : '';
    const cleanPath = targetUrl
      .slice(0, queryIdx !== -1 ? queryIdx : undefined)
      .replace(/^\/api\/index(\.(ts|js|cjs|mjs))?/, '');
    targetUrl = (cleanPath ? cleanPath : '/api') + query;
  }

  if (!targetUrl.startsWith('/api/') && targetUrl !== '/api') {
    targetUrl = '/api' + (targetUrl.startsWith('/') ? '' : '/') + targetUrl;
  }

  req.url = targetUrl;

  try {
    return app(req, res);
  } catch (err) {
    console.error('[vercel-handler:error]', err);
    if (!res.headersSent) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.status(500).json({
        success: false,
        error: 'Sunucu isteği işlenirken beklenmeyen bir hata oluştu.',
      });
    }
  }
}
