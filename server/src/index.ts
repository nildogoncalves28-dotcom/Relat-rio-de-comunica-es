import { createApp } from './app.ts';
import { env } from './config/env.ts';

createApp().listen(env.PORT, () => console.log(`API a escutar na porta ${env.PORT}`));
