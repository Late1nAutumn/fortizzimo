// Sandboxed preload: expose a whitelisted invoke/on bridge as window.fz (design §3.3).
import { contextBridge, ipcRenderer } from 'electron';
import { INVOKE_CHANNELS, EVENT_CHANNELS } from '../shared/channels.js';

const invokeSet = new Set(INVOKE_CHANNELS);
const eventSet = new Set(EVENT_CHANNELS);

contextBridge.exposeInMainWorld('fz', {
  invoke(channel, payload) {
    if (!invokeSet.has(channel)) return Promise.reject(new Error(`Channel not allowed: ${channel}`));
    return ipcRenderer.invoke(channel, payload);
  },
  on(channel, cb) {
    if (!eventSet.has(channel)) throw new Error(`Event not allowed: ${channel}`);
    const listener = (_e, payload) => cb(payload);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  },
});
