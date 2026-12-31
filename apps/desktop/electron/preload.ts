import { contextBridge } from 'electron';
import { app } from 'electron';

contextBridge.exposeInMainWorld('raelApp', {
  platform: process.platform,
  version: app.getVersion(),
  isPackaged: app.isPackaged,
  mode: 'local',
});
