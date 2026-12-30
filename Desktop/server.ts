// Headless development server (no Electron): npm run dev:server
import { join } from 'node:path';
import { startServer } from '../Backend/src/server.ts';
declare const __VERSION__: string;
const no = async (): Promise<never> => { throw new Error('Chỉ có trong ứng dụng desktop'); };
void startServer({ dataDir: process.env.BUSTRIP_DATA ?? '.data', webDir: join(__dirname, '../web'), port: Number(process.env.PORT ?? 5178), version: __VERSION__, ...(process.env.BUSTRIP_TOKEN ? { token: process.env.BUSTRIP_TOKEN } : {}), ports: { connect: no, disconnect: no, update: no, openFolder: no, devMode: true } })
  .then((s) => console.log(`Game:  http://127.0.0.1:${s.port}/Game/?token=${s.token}\nAdmin: http://127.0.0.1:${s.port}/Admin/?token=${s.token}`));
