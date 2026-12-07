import { defineConfig, loadEnv } from 'vite';
import { magiRelay } from './server/magi-relay.mjs';

export default defineConfig(({ mode }) => {
  // 把 .env.local 里的接口凭据交给服务端中继（不带 VITE_ 前缀的变量不会进前端代码）
  const env = loadEnv(mode, process.cwd(), '');
  for (const k of ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_BASE_URL']) if (env[k] && !process.env[k]) process.env[k] = env[k];
  return { plugins: [magiRelay()] };
});
