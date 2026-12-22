/* eslint-disable @typescript-eslint/no-explicit-any */
import { CityMeta, CityStation, ZoneInfo } from './types';

export const BASANTPUR_CITY: CityMeta = {
  id: 'basantpur',
  name: 'Basantpur',
  country: 'India',
  fullTitle: 'BASANTPUR — INDIA',
  script: 'बसंतपुर',
  lang: 'hi',
  accent: '#c94e2c',
  line: 'Basantpur Metro & Ring Corridor',
  modulePath: '/assets/bangalore-BiJRdCCu.js',
  defaultSpawnZ: 15.6,
  defaultFollowDist: 4.8,
  defaultYaw: Math.PI * 1.5,
  defaultPitch: 0.22,
};

export interface BasantpurDistrict {
  id: string;
  legacyIds: string[];
  x: number;
  z: number;
  label: string;
  native: string;
  kind: string;
}

export const BASANTPUR_DISTRICTS: BasantpurDistrict[] = [
  {
    id: 'secretariat',
    legacyIds: ['vidhana'],
    x: -502,
    z: 15.6,
    label: 'Basantpur Secretariat',
    native: 'बसंतपुर सचिवालय',
    kind: 'Civic & Government Quarter',
  },
  {
    id: 'bagh',
    legacyIds: ['cubbon'],
    x: -251,
    z: 16.5,
    label: 'Basant Bagh',
    native: 'बसंत बाग़',
    kind: 'Central Park & Library',
  },
  {
    id: 'rajpath',
    legacyIds: ['mgroad'],
    x: 0,
    z: 15.6,
    label: 'Rajpath Market',
    native: 'राजपथ बाज़ार',
    kind: 'Commercial Market & Plaza',
  },
  {
    id: 'chowk',
    legacyIds: ['trinity'],
    x: 251,
    z: 15.6,
    label: 'Gandhi Chowk',
    native: 'गांधी चौक',
    kind: 'Main Highway Intersection',
  },
  {
    id: 'bazaar',
    legacyIds: ['halasuru'],
    x: 502,
    z: 15.6,
    label: 'Purana Bazaar',
    native: 'पुराना बाज़ार',
    kind: 'Heritage Bazaar & Basant Sarovar',
  },
  {
    id: 'colony',
    legacyIds: ['indiranagar'],
    x: 754,
    z: 15.6,
    label: 'Gulmohar Colony',
    native: 'गुलमोहर कॉलोनी',
    kind: 'Residential Neighbourhood',
  },
];

export const BASANTPUR_STATIONS: CityStation[] = BASANTPUR_DISTRICTS.map((d) => ({
  id: d.id,
  x: d.x,
  z: d.z,
  label: d.label,
  native: d.native,
}));

const TEXT_REPLACEMENTS: Array<[RegExp, string]> = [
  [/bengaluru|bangalore/gi, 'Basantpur'],
  [/ಬೆಂಗಳೂರು/g, 'बसंतपुर'],
  [/ನಮ್ಮ\s*ಮೆಟ್ರೋ/g, 'बसंतपुर मेट्रो'],
  [/ನಮ್ಮ/g, 'बसंतपुर'],
  [/namma\s*metro/gi, 'Basantpur Metro'],
  [/namma/gi, 'Basantpur'],
  [/vidhana\s*soudha/gi, 'Basantpur Secretariat'],
  [/ವಿಧಾನ\s*ಸೌಧ/g, 'बसंतपुर सचिवालय'],
  [/cubbon\s*park/gi, 'Basant Bagh'],
  [/ಕಬ್ಬನ್\s*ಪಾರ್ಕ್|ಕಬ್ಬನ್\s*ಉದ್ಯಾನ/g, 'बसंत बाग़'],
  [/cubbon/gi, 'Basant Bagh'],
  [/mahatma\s*gandhi\s*road|m\.?\s*g\.?\s*road/gi, 'Rajpath Market'],
  [/ಮಹಾತ್ಮ\s*ಗಾಂಧಿ\s*ರಸ್ತೆ/g, 'राजपथ बाज़ार'],
  [/brigade\s*road|brigade/gi, 'Subhash Marg'],
  [/trinity/gi, 'Gandhi Chowk'],
  [/ಟ್ರಿನಿಟಿ/g, 'गांधी चौक'],
  [/ulsoor\s*lake/gi, 'Basant Sarovar'],
  [/halasuru|ulsoor/gi, 'Purana Bazaar'],
  [/ಹಲಸೂರು\s*ಕೆರೆ/g, 'बसंत सरोवर'],
  [/ಹಲಸೂರು/g, 'पुराना बाज़ार'],
  [/indiranagar/gi, 'Gulmohar Colony'],
  [/ಇಂದಿರಾನಗರ/g, 'गुलमोहर कॉलोनी'],
  [/karnataka|mangalore|mumbai|kolkata|chennai|hyderabad|ahmedabad|lucknow|varanasi|jaipur|delhi/gi, 'Basantpur'],
  [/पोलिस|ಪೊಲೀಸ್/g, 'पुलिस'],
];

export function sanitizeBasantpurText(input: string): string {
  if (!input) return input;
  let out = input;
  for (const [pattern, replacement] of TEXT_REPLACEMENTS) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

/**
 * Normalizes any district/zone output from the underlying map descriptor
 * so every location, metro line, lake, park, and neighborhood belongs exclusively to BASANTPUR — INDIA.
 */
export function resolveBasantpurZone(rawZone: any, x: number, z: number, wrapX: (v: number) => number): ZoneInfo {
  const rawLatin = typeof rawZone?.latin === 'string' ? rawZone.latin.trim() : '';
  const rawNative = typeof rawZone?.deva === 'string' ? rawZone.deva.trim() : '';

  if (rawLatin) {
    const cleanLatin = sanitizeBasantpurText(rawLatin).toUpperCase();
    const cleanNative = sanitizeBasantpurText(rawNative) || 'बसंतपुर';
    return { native: cleanNative, latin: cleanLatin };
  }

  // Fallback to closest Basantpur neighborhood
  const wx = wrapX(x);
  let best = BASANTPUR_DISTRICTS[2];
  let bestDist = Infinity;
  for (const d of BASANTPUR_DISTRICTS) {
    const dist = Math.abs(wrapX(wx - d.x));
    if (dist < bestDist) {
      bestDist = dist;
      best = d;
    }
  }
  if (Math.abs(z) < 17 && bestDist < 55) {
    return { native: `${best.native} मेट्रो`, latin: `${best.label.toUpperCase()} METRO` };
  }
  return { native: best.native, latin: best.label.toUpperCase() };
}

/**
 * Temporarily wraps CanvasRenderingContext2D fillText/strokeText while building
 * Basantpur's procedural 3D signboard texture atlas so all shop boards, metro signs,
 * and street arches carry Basantpur branding rather than legacy city names.
 */
export async function withBasantpurSignSanitizer<T>(fn: () => Promise<T> | T): Promise<T> {
  if (typeof CanvasRenderingContext2D === 'undefined') return await fn();
  const proto = CanvasRenderingContext2D.prototype;
  const origFill = proto.fillText;
  const origStroke = proto.strokeText;

  proto.fillText = function (text: string, x: number, y: number, maxWidth?: number) {
    const clean = typeof text === 'string' ? sanitizeBasantpurText(text) : text;
    return maxWidth !== undefined
      ? origFill.call(this, clean, x, y, maxWidth)
      : origFill.call(this, clean, x, y);
  };
  proto.strokeText = function (text: string, x: number, y: number, maxWidth?: number) {
    const clean = typeof text === 'string' ? sanitizeBasantpurText(text) : text;
    return maxWidth !== undefined
      ? origStroke.call(this, clean, x, y, maxWidth)
      : origStroke.call(this, clean, x, y);
  };

  try {
    return await fn();
  } finally {
    proto.fillText = origFill;
    proto.strokeText = origStroke;
  }
}
