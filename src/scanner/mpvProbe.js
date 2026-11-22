import { spawn } from 'node:child_process';
import { MPV_PROBE_TIMEOUT_MS } from '../shared/constants/index.js';
import { longPathPrefix } from '../shared/pathUtil.js';

const BEGIN = 'FZPROBE_BEGIN';
const END = 'FZPROBE_END';
const FIELDS = Object.freeze([
  ['duration', '${=duration:}'],
  ['codec', '${audio-codec-name:}'],
  ['sampleRate', '${audio-params/samplerate:}'],
  ['channels', '${audio-params/channel-count:}'],
  ['title', '${metadata/by-key/title:}'],
  ['artist', '${metadata/by-key/artist:}'],
  ['album', '${metadata/by-key/album:}'],
  ['albumArtist', '${metadata/by-key/album_artist:}'],
  ['date', '${metadata/by-key/date:}'],
  ['track', '${metadata/by-key/track:}'],
  ['disc', '${metadata/by-key/disc:}'],
  ['genre', '${metadata/by-key/genre:}'],
]);
const CUE_MARK = 'FZPROBE_CUESHEET';
const FIELD_SEP = '\t';

/**
 * Probe a file with the bundled mpv console binary (fallback for formats music-metadata lacks).
 * @param {string} mpvConsolePath path to mpv.com
 */
export function mpvProbe(mpvConsolePath, absPath) {
  const msg =
    BEGIN + '\n' + FIELDS.map((f) => f[1]).join(FIELD_SEP) + '\n' + CUE_MARK + '\n${metadata/by-key/cuesheet:}\n' + END;
  const args = [
    // Note: changing --msg-level suppresses --term-playing-msg, so stdout is filtered by markers instead.
    '--no-config', '--ao=null', '--ao-null-untimed=yes', '--vid=no', '--length=0.2',
    `--term-playing-msg=${msg}`, '--', longPathPrefix(absPath),
  ];
  return new Promise((resolve, reject) => {
    const p = spawn(mpvConsolePath, args, { windowsHide: true });
    let out = '';
    p.stdout.setEncoding('utf8');
    p.stdout.on('data', (d) => {
      out += d;
    });
    const timer = setTimeout(() => p.kill(), MPV_PROBE_TIMEOUT_MS);
    p.on('error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
    p.on('close', () => {
      clearTimeout(timer);
      out = out.replace(/\r/g, '');
      const b = out.indexOf(BEGIN);
      const e = out.indexOf(END, b);
      if (b < 0 || e < 0) return reject(new Error('mpv could not open this file'));
      const body = out.slice(b + BEGIN.length + 1, e).replace(/\r/g, '');
      const [fieldLine, rest] = [body.slice(0, body.indexOf('\n')), body.slice(body.indexOf('\n') + 1)];
      const parts = fieldLine.split(FIELD_SEP);
      const r = {};
      FIELDS.forEach((f, i) => {
        r[f[0]] = parts[i] || null;
      });
      const cue = rest.startsWith(CUE_MARK) ? rest.slice(CUE_MARK.length + 1).trim() : '';
      const duration = r.duration ? Number(r.duration) : null;
      if (!r.codec) return reject(new Error('No decodable audio stream'));
      resolve({
        durationSec: Number.isFinite(duration) ? duration : null,
        codec: r.codec,
        container: null,
        sampleRate: r.sampleRate ? Number(r.sampleRate) : null,
        channels: r.channels ? Number(r.channels) : null,
        bitDepth: null,
        bitrate: null,
        tags: {
          title: r.title, artist: r.artist, album: r.album, albumArtist: r.albumArtist,
          trackNo: r.track ? parseInt(r.track, 10) || null : null,
          discNo: r.disc ? parseInt(r.disc, 10) || null : null,
          year: r.date ? Number((/(\d{4})/.exec(r.date) || [])[1]) || null : null,
          genre: r.genre,
          trackTotal: null, discTotal: null, compilation: null,
        },
        hasEmbeddedCover: false,
        embeddedCue: cue || null,
      });
    });
  });
}
