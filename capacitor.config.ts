import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.dinoprint.app',
  appName: 'DinoPrint',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    BluetoothLe: {
      displayStrings: {
        scanning: 'Пошук MXW01...',
        cancel: 'Скасувати',
        availableDevices: 'Знайдені принтери',
        noDeviceFound: 'Принтер не знайдено',
      },
    },
  },
};

export default config;
