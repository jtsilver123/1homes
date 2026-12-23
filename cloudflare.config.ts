import { bindings, defineConfig, defineWorker, triggers } from 'cf/config';

export default defineConfig({
  worker: defineWorker({
    name: 'cabo-direct',
    entrypoint: './worker.ts',
    compatibilityDate: '2026-12-17',
    assets: {
      htmlHandling: 'none',
      notFoundHandling: 'none',
      runWorkerFirst: ['/*', '!/_next/static/*', '!/*/_next/static/*'],
    },
    triggers: [triggers.scheduled({ schedule: '*/15 * * * *' })],
    env: {
      ASSETS: bindings.assets(),
      PHOTOS: bindings.r2({ name: 'cabo-direct-photos' }),
      // Owners' documents. Keep this bucket private: no public address or custom domain.
      PROOFS: bindings.r2({ name: 'cabo-direct-proofs' }),
      // Sends alerts. Needs a domain set up under Email Service in the Cloudflare dashboard.
      EMAIL: bindings.sendEmail(),
      // A deploy is refused until each of these has a value.
      SITE_URL: bindings.secret(),
      SUPABASE_SERVICE_ROLE_KEY: bindings.secret(),
      TURNSTILE_SECRET_KEY: bindings.secret(),
      SYNC_KEY: bindings.secret(),
      // Optional: email alerts and AI help stay off until these are set.
      // EMAIL_FROM: bindings.secret(),
      // ANTHROPIC_API_KEY: bindings.secret(),
      // Turn these on when Stripe is set up. Until then, card payment stays refused.
      // STRIPE_SECRET_KEY: bindings.secret(),
      // STRIPE_WEBHOOK_SECRET: bindings.secret(),
    },
  }),
});
