import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.onrender.clash_of_trash.twa',
  appName: 'Trash Manal',
  webDir: 'dist',
  // Bundle the single-file build for an instant custom loading screen.
  // The client resolves the live API/WS endpoints itself when running native.
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
  android: {
    backgroundColor: '#070a0f',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
