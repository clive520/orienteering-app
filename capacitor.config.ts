import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.clive.orienteering',
  appName: '定向越野挑戰賽',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
};

export default config;
