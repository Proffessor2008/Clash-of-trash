import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.onrender.clash_of_trash.twa',
  appName: 'Trash Manal',
  webDir: 'dist',
  // Load the live HTTPS game. It already contains the full-screen web loader,
  // while the native launch theme hides the app icon.
  server: {
    url: 'https://clash-of-trash.onrender.com',
    androidScheme: 'https',
    cleartext: false,
    allowNavigation: ['clash-of-trash.onrender.com'],
  },
  android: {
    backgroundColor: '#070a0f',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
