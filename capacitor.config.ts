import type { CapacitorConfig } from '@capacitor/cli';

// TODO: Replace appId and appName with your final production mobile bundle identifier & app title.
const config: CapacitorConfig = {
  appId: 'com.realestatecrm.app',
  appName: process.env.NEXT_PUBLIC_APP_NAME || 'Real Estate CRM',
  webDir: 'public'
};

export default config;
