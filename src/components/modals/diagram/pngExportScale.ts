import { storage } from '@/utils/logger';

export const PNG_EXPORT_SCALE_STORAGE_KEY = 'mermaid-studio-png-export-scale';
export const PNG_EXPORT_SCALE_MIN = 1;
export const PNG_EXPORT_SCALE_MAX = 10;
export const PNG_EXPORT_SCALE_STEP = 1;
export const PNG_EXPORT_SCALE_DEFAULT = 2;
export const PNG_EXPORT_SCALE_TICKS = [1, 4, 7, 10] as const;

export const DEFAULT_SVG_WIDTH = 800;
export const DEFAULT_SVG_HEIGHT = 600;
export const MAX_CANVAS_SIDE = 16384;
export const MAX_CANVAS_AREA = 67_108_864;

/**
 * Parse and validate a PNG export scale value against [1, 10] in exact 1x integer steps.
 * Returns PNG_EXPORT_SCALE_DEFAULT (2) for missing, non-numeric, out-of-range,
 * or non-integer inputs.
 */
export function parsePngExportScale(raw: string | null | undefined): number {
  if (raw === null || raw === undefined) return PNG_EXPORT_SCALE_DEFAULT;
  const trimmed = raw.trim();
  if (trimmed.length === 0) return PNG_EXPORT_SCALE_DEFAULT;

  const parsed = Number(trimmed);
  if (
    !Number.isFinite(parsed) ||
    parsed < PNG_EXPORT_SCALE_MIN ||
    parsed > PNG_EXPORT_SCALE_MAX ||
    !Number.isInteger(parsed)
  ) {
    return PNG_EXPORT_SCALE_DEFAULT;
  }

  return parsed;
}

/** Read the persisted PNG export scale via the safe storage wrapper. */
export function readStoredPngExportScale(): number {
  return parsePngExportScale(storage.getItem(PNG_EXPORT_SCALE_STORAGE_KEY));
}

/** Validate and persist a PNG export scale via the safe storage wrapper. */
export function writeStoredPngExportScale(scale: number): number {
  const valid = parsePngExportScale(String(scale));
  storage.setItem(PNG_EXPORT_SCALE_STORAGE_KEY, String(valid));
  return valid;
}

/** Format a numeric PNG scale factor with the Unicode multiplication sign. */
export function formatPngScale(scale: number): string {
  return `${scale}×`;
}

/** Extract positive viewBox width/height from the opening <svg> tag, falling back to 800x600. */
export function extractSvgViewBoxDimensions(svg: string): { width: number; height: number } {
  const openTagMatch = svg.match(/<svg\b[^>]*>/i);
  if (!openTagMatch) {
    return { width: DEFAULT_SVG_WIDTH, height: DEFAULT_SVG_HEIGHT };
  }

  const vbMatch = openTagMatch[0].match(/\bviewBox\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
  const rawViewBox = vbMatch?.[1] ?? vbMatch?.[2];
  if (!rawViewBox) {
    return { width: DEFAULT_SVG_WIDTH, height: DEFAULT_SVG_HEIGHT };
  }

  const parts = rawViewBox
    .trim()
    .split(/[\s,]+/)
    .map(Number);

  if (
    parts.length >= 4 &&
    Number.isFinite(parts[2]) &&
    Number.isFinite(parts[3]) &&
    parts[2] > 0 &&
    parts[3] > 0
  ) {
    return { width: parts[2], height: parts[3] };
  }

  return { width: DEFAULT_SVG_WIDTH, height: DEFAULT_SVG_HEIGHT };
}

/**
 * Scale base SVG dimensions and clamp to MAX_CANVAS_SIDE and MAX_CANVAS_AREA
 * while preserving aspect ratio.
 */
export function computeScaledPngDimensions(
  baseWidth: number,
  baseHeight: number,
  scale: number
): { targetW: number; targetH: number } {
  const safeW = Number.isFinite(baseWidth) && baseWidth > 0 ? baseWidth : DEFAULT_SVG_WIDTH;
  const safeH = Number.isFinite(baseHeight) && baseHeight > 0 ? baseHeight : DEFAULT_SVG_HEIGHT;
  const safeScale = Number.isFinite(scale) && scale > 0 ? scale : 1;

  const desiredW = safeW * safeScale;
  const desiredH = safeH * safeScale;

  const sideScale = Math.min(1, MAX_CANVAS_SIDE / desiredW, MAX_CANVAS_SIDE / desiredH);
  const desiredArea = desiredW * desiredH;
  const areaScale = desiredArea > MAX_CANVAS_AREA ? Math.sqrt(MAX_CANVAS_AREA / desiredArea) : 1;
  const clampFactor = Math.min(sideScale, areaScale);

  if (clampFactor < 1) {
    const targetW = Math.min(MAX_CANVAS_SIDE, Math.max(1, Math.floor(desiredW * clampFactor)));
    const targetH = Math.min(MAX_CANVAS_SIDE, Math.max(1, Math.floor(desiredH * clampFactor)));
    return { targetW, targetH };
  }

  const roundedW = Math.min(MAX_CANVAS_SIDE, Math.max(1, Math.round(desiredW)));
  const roundedH = Math.min(MAX_CANVAS_SIDE, Math.max(1, Math.round(desiredH)));
  if (roundedW * roundedH > MAX_CANVAS_AREA) {
    return {
      targetW: Math.min(MAX_CANVAS_SIDE, Math.max(1, Math.floor(desiredW))),
      targetH: Math.min(MAX_CANVAS_SIDE, Math.max(1, Math.floor(desiredH))),
    };
  }

  return { targetW: roundedW, targetH: roundedH };
}

/**
 * Update or insert width/height attributes on ONLY the opening <svg> tag and
 * strip any inline max-width constraint from that tag so >1x rasterization is
 * never clamped to 1x by Mermaid's root max-width style.
 */
export function applyScaledSvgDimensions(svg: string, targetW: number, targetH: number): string {
  const safeW = Math.max(1, Math.round(Number.isFinite(targetW) ? targetW : DEFAULT_SVG_WIDTH));
  const safeH = Math.max(1, Math.round(Number.isFinite(targetH) ? targetH : DEFAULT_SVG_HEIGHT));

  return svg.replace(
    /<svg\b([^>]*?)(\s*\/?)>/i,
    (_full, attrs: string, closing: string) => {
      let nextAttrs = attrs;

      if (/(^|\s)width\s*=\s*(?:"[^"]*"|'[^']*')/i.test(nextAttrs)) {
        nextAttrs = nextAttrs.replace(
          /(^|\s)width\s*=\s*(?:"[^"]*"|'[^']*')/i,
          `$1width="${safeW}"`
        );
      } else {
        nextAttrs = `${nextAttrs} width="${safeW}"`;
      }

      if (/(^|\s)height\s*=\s*(?:"[^"]*"|'[^']*')/i.test(nextAttrs)) {
        nextAttrs = nextAttrs.replace(
          /(^|\s)height\s*=\s*(?:"[^"]*"|'[^']*')/i,
          `$1height="${safeH}"`
        );
      } else {
        nextAttrs = `${nextAttrs} height="${safeH}"`;
      }

      nextAttrs = nextAttrs.replace(
        /(^|\s)style\s*=\s*(?:"([^"]*)"|'([^']*)')/i,
        (_styleMatch, leading: string, dqBody: string | undefined, sqBody: string | undefined) => {
          const quote = dqBody !== undefined ? '"' : "'";
          const body = dqBody ?? sqBody ?? '';
          const cleaned = body
            .replace(/(?:^|;)\s*max-width\s*:\s*[^;]+/gi, '')
            .replace(/^\s*;+\s*/, '')
            .trim();
          if (cleaned.length === 0) {
            return '';
          }
          return `${leading}style=${quote}${cleaned}${quote}`;
        }
      );

      return `<svg${nextAttrs}${closing}>`;
    }
  );
}
