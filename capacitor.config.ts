import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.foodhunt.game',
  appName: 'Food Hunt',
  webDir: 'dist',
  backgroundColor: '#2b1a10',
  android: { allowMixedContent: false },
};
export default config;
