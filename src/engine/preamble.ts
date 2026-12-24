import QRCodeStyling, { type Options as QRCodeStylingOptions } from 'qr-code-styling';
import type { SvgValue } from './types';

export function isSvgValue(value: unknown): value is SvgValue {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as { __type?: unknown }).__type === 'svg' &&
    typeof (value as { content?: unknown }).content === 'string'
  );
}

export function svg(content: string): SvgValue {
  const str = String(content ?? '').trim();
  if (!str.includes('<svg')) {
    throw new Error('svg() expects a valid SVG markup string containing "<svg".');
  }
  return {
    __type: 'svg',
    content: str,
  };
}

async function rawDataToString(raw: Blob | Buffer | Uint8Array | null): Promise<string> {
  if (!raw) {
    throw new Error('QR code generator returned empty SVG data.');
  }
  if (typeof (raw as Blob).text === 'function') {
    return await (raw as Blob).text();
  }
  if (typeof Buffer !== 'undefined' && Buffer.isBuffer(raw)) {
    return raw.toString('utf8');
  }
  if (raw instanceof Uint8Array) {
    return new TextDecoder('utf-8').decode(raw);
  }
  throw new Error('Unsupported raw data type returned by qr-code-styling.');
}

export type QrOptions = Partial<Omit<QRCodeStylingOptions, 'data' | 'type'>>;

/**
 * Generates an SVG QR code using `qr-code-styling`, exposing all underlying
 * `qr-code-styling` options (dotsOptions, cornersSquareOptions, cornersDotOptions,
 * backgroundOptions, qrOptions, image, imageOptions, width, height, margin, etc.).
 */
export async function qr(
  url: string,
  options: QrOptions = {},
): Promise<SvgValue> {
  const data = String(url ?? '');
  if (!data) {
    throw new Error('qr(url, options) requires a non-empty string for "url".');
  }

  const mergedOptions: QRCodeStylingOptions = {
    width: 300,
    height: 300,
    margin: 0,
    ...options,
    type: 'svg',
    data,
  };

  const instance = new QRCodeStyling(mergedOptions);
  const raw = await instance.getRawData('svg');
  const svgString = await rawDataToString(raw as Blob | Buffer | Uint8Array | null);
  return svg(svgString);
}

export interface PreambleHelpers {
  qr: typeof qr;
  svg: typeof svg;
}

export function createPreamble(): PreambleHelpers {
  return {
    qr,
    svg,
  };
}
