import fs from 'fs';
import path from 'path';
import checker from 'vite-plugin-checker';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react-swc';

// ----------------------------------------------------------------------

const PORT = 3039;
const HTTPS_KEY = process.env.VITE_HTTPS_KEY;
const HTTPS_CERT = process.env.VITE_HTTPS_CERT;
const HTTPS_CONFIG =
  HTTPS_KEY && HTTPS_CERT
    ? {
        key: fs.readFileSync(HTTPS_KEY),
        cert: fs.readFileSync(HTTPS_CERT),
      }
    : undefined;

export default defineConfig(({ mode }) => {
  /** All keys from `.env`, `.env.local`, `.env.<mode>`, etc. — used for legacy REACT_APP_* and VITE_* at build/preview time. */
  const env = loadEnv(mode, process.cwd(), '');
  const reactApi1 = env.REACT_APP_API_BASE_URL || env.VITE_API_BASE_URL || '';
  const reactApi2 = env.REACT_APP_API_BASE_URL_V2 || env.VITE_API_BASE_URL_V2 || '';
  const nodeEnv = mode === 'production' ? 'production' : 'development';

  return {
    define: {
      // Expose REACT_APP_* env vars to the client (Vite only exposes VITE_* by default)
      'process.env.REACT_APP_API_BASE_URL': JSON.stringify(reactApi1),
      'process.env.REACT_APP_API_BASE_URL_V2': JSON.stringify(reactApi2),
      'process.env.REACT_APP_TIWATER_API_KEY': JSON.stringify(
        process.env.REACT_APP_TIWATER_API_KEY || env.REACT_APP_TIWATER_API_KEY || ''
      ),
      'process.env.REACT_APP_ICON_URL': JSON.stringify(
        process.env.REACT_APP_ICON_URL || env.REACT_APP_ICON_URL || ''
      ),
      'process.env.NODE_ENV': JSON.stringify(nodeEnv === 'production' ? 'production' : 'development'),
    },
    plugins: [
      react(),
      checker({
        typescript: true,
        eslint: {
          lintCommand: 'eslint "./src/**/*.{js,jsx,ts,tsx}"',
          dev: { logLevel: ['error'] },
        },
        overlay: {
          position: 'tl',
          initialIsOpen: false,
        },
      }),
    ],
    resolve: {
      alias: [
        {
          find: /^~(.+)/,
          replacement: path.join(process.cwd(), 'node_modules/$1'),
        },
        {
          find: /^src(.+)/,
          replacement: path.join(process.cwd(), 'src/$1'),
        },
      ],
    },
    server: { port: PORT, host: true, https: HTTPS_CONFIG },
    preview: { port: PORT, host: true },
    // Vite 8 minifies with oxc, so esbuild.drop is ignored. Strip console only on the production build.
    build:
      mode === 'production'
        ? {
            rolldownOptions: {
              output: {
                minify: {
                  compress: { dropConsole: true, dropDebugger: true },
                  mangle: true,
                },
              },
            },
          }
        : undefined,
  };
});
