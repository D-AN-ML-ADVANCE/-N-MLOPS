import type { E2EConfig } from 'e2e';
import { web } from '@e2e-dev/web';
import { gateway } from 'ai';

export default {
  targets: [
    {
      name: 'edge',
      engine: web({
        browser: 'chromium',
        connect: {
          cdpEndpoint: async () => {
            const response = await fetch('http://127.0.0.1:9223/json/version');
            const data = await response.json();
            return data.webSocketDebuggerUrl;
          },
        },
      }),
      app: {
        url: 'http://localhost:3000',
      },
    },
  ],
  agents: {
    default: {
      model: gateway('openai/gpt-6-luna-fast'),
      system: 'You are a thorough QA agent. Verify every outcome on screen.',
    },
  },
} satisfies E2EConfig;