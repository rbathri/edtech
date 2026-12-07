import type { NextConfig } from 'next';

const config: NextConfig = {
  // the engine is a workspace package, built to dist/ before the app
  transpilePackages: ['@edtech/engine'],
  serverExternalPackages: ['pg'],
  poweredByHeader: false,
};

export default config;
