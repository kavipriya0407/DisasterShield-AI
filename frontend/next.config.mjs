import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const wasmSwcDir = path.join(__dirname, 'node_modules', '@next', 'swc-wasm-nodejs');

if (!process.env.NEXT_TEST_WASM_DIR && existsSync(path.join(wasmSwcDir, 'wasm.js'))) {
  process.env.NEXT_TEST_WASM_DIR = wasmSwcDir;
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  outputFileTracingRoot: __dirname,
  async rewrites() {
    const backendUrl =
      process.env.BACKEND_INTERNAL_URL || "http://127.0.0.1:8000";
    return [
      {
        source: "/api/:path*",
        destination: `${backendUrl}/api/:path*`,
      },
    ];
  },
  // Use webpack instead of Turbopack to avoid SWC binary issues
  experimental: {
    webpackBuildWorker: false,
  },
  webpack: (config) => {
    // Use webpack configuration
    config.resolve.extensions.push('.js', '.json');

    // Compile Tailwind CSS v4 when running Next.js in Webpack mode
    const tailwindLoader = {
      loader: '@tailwindcss/turbopack',
      options: { base: __dirname },
    };

    const attachTailwindLoader = (rules) => {
      if (!Array.isArray(rules)) return;
      for (const rule of rules) {
        if (!rule || typeof rule !== 'object') continue;
        if (Array.isArray(rule.oneOf)) {
          attachTailwindLoader(rule.oneOf);
        }
        if (Array.isArray(rule.use)) {
          const hasPostcss = rule.use.some(
            (entry) =>
              entry &&
              typeof entry === 'object' &&
              typeof entry.loader === 'string' &&
              entry.loader.includes('postcss-loader')
          );
          if (hasPostcss) {
            rule.use.push(tailwindLoader);
          }
        }
      }
    };

    attachTailwindLoader(config.module?.rules);
    return config;
  },
};

export default nextConfig;
