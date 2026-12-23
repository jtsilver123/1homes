interface CloudflareEnv {
  SYNC_KEY?: string;
  SITE_URL?: string;
  PHOTOS: {
    get(key: string): Promise<{ body: ReadableStream; httpEtag: string; httpMetadata?: { contentType?: string } } | null>;
  };
}
