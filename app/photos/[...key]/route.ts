import { getCloudflareContext } from '@opennextjs/cloudflare';

/** Serves the home's photos from the R2 bucket. */
export async function GET(_: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const { env } = await getCloudflareContext({ async: true });
  const o = await env.PHOTOS.get((await params).key.join('/'));
  if (!o) return new Response('Not found', { status: 404 });
  return new Response(o.body, { headers: {
    'content-type': o.httpMetadata?.contentType ?? 'application/octet-stream',
    'cache-control': 'public, max-age=86400', etag: o.httpEtag, 'x-content-type-options': 'nosniff',
  } });
}
