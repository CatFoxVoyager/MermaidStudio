import { describe, it, expect, beforeEach, vi } from 'vitest';
import { storage } from '@/utils/logger';
import {
  PNG_EXPORT_SCALE_STORAGE_KEY,
  PNG_EXPORT_SCALE_MIN,
  PNG_EXPORT_SCALE_MAX,
  PNG_EXPORT_SCALE_STEP,
  PNG_EXPORT_SCALE_DEFAULT,
  MAX_CANVAS_SIDE,
  MAX_CANVAS_AREA,
  parsePngExportScale,
  readStoredPngExportScale,
  writeStoredPngExportScale,
  formatPngScale,
  extractSvgViewBoxDimensions,
  computeScaledPngDimensions,
  applyScaledSvgDimensions,
} from '../pngExportScale';

describe('pngExportScale', () => {
  beforeEach(() => {
    localStorage.removeItem(PNG_EXPORT_SCALE_STORAGE_KEY);
    vi.restoreAllMocks();
  });

  describe('constants', () => {
    it('exports expected scale bounds, storage key, and canvas limits', () => {
      expect(PNG_EXPORT_SCALE_STORAGE_KEY).toBe('mermaid-studio-png-export-scale');
      expect(PNG_EXPORT_SCALE_MIN).toBe(1);
      expect(PNG_EXPORT_SCALE_MAX).toBe(10);
      expect(PNG_EXPORT_SCALE_STEP).toBe(1);
      expect(PNG_EXPORT_SCALE_DEFAULT).toBe(2);
      expect(MAX_CANVAS_SIDE).toBe(16384);
      expect(MAX_CANVAS_AREA).toBe(67_108_864);
    });
  });

  describe('parsePngExportScale', () => {
    it.each([
      ['1', 1],
      ['2', 2],
      ['3', 3],
      ['5', 5],
      ['8', 8],
      ['10', 10],
      [' 3 ', 3],
      ['  10\t', 10],
    ])('accepts valid step value %j -> %d', (raw, expected) => {
      expect(parsePngExportScale(raw)).toBe(expected);
    });

    it.each([
      null,
      undefined,
      '',
      '   ',
      'abc',
      'NaN',
      'Infinity',
      '-Infinity',
      '2px',
      '0.25',
      '0.5',
      '0',
      '-2',
      '1.5',
      '2.5',
      '4.5',
      '11',
      '1.25',
      '2.3',
    ])('falls back to default (2) for invalid value %j', raw => {
      expect(parsePngExportScale(raw)).toBe(PNG_EXPORT_SCALE_DEFAULT);
    });
  });

  describe('storage persistence', () => {
    it('reads through storage.getItem and falls back to 2 when missing or invalid', () => {
      const getSpy = vi.spyOn(storage, 'getItem');
      expect(readStoredPngExportScale()).toBe(2);
      expect(getSpy).toHaveBeenCalledWith(PNG_EXPORT_SCALE_STORAGE_KEY);

      localStorage.setItem(PNG_EXPORT_SCALE_STORAGE_KEY, '8');
      expect(readStoredPngExportScale()).toBe(8);

      localStorage.setItem(PNG_EXPORT_SCALE_STORAGE_KEY, '1.5');
      expect(readStoredPngExportScale()).toBe(2);
    });

    it('writes valid scale via storage.setItem and normalizes invalid inputs to 2', () => {
      const setSpy = vi.spyOn(storage, 'setItem');

      expect(writeStoredPngExportScale(10)).toBe(10);
      expect(setSpy).toHaveBeenCalledWith(PNG_EXPORT_SCALE_STORAGE_KEY, '10');
      expect(localStorage.getItem(PNG_EXPORT_SCALE_STORAGE_KEY)).toBe('10');

      expect(writeStoredPngExportScale(11)).toBe(2);
      expect(setSpy).toHaveBeenCalledWith(PNG_EXPORT_SCALE_STORAGE_KEY, '2');
      expect(localStorage.getItem(PNG_EXPORT_SCALE_STORAGE_KEY)).toBe('2');

      expect(writeStoredPngExportScale(2.5)).toBe(2);
      expect(localStorage.getItem(PNG_EXPORT_SCALE_STORAGE_KEY)).toBe('2');

      expect(writeStoredPngExportScale(Number.NaN)).toBe(2);
      expect(localStorage.getItem(PNG_EXPORT_SCALE_STORAGE_KEY)).toBe('2');
    });
  });

  describe('formatPngScale', () => {
    it('formats numeric scales with the Unicode multiplication sign', () => {
      expect(formatPngScale(1)).toBe('1×');
      expect(formatPngScale(2)).toBe('2×');
      expect(formatPngScale(10)).toBe('10×');
    });
  });

  describe('extractSvgViewBoxDimensions', () => {
    it('parses whitespace- and comma-separated viewBox attributes on opening <svg>', () => {
      expect(
        extractSvgViewBoxDimensions(
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80"></svg>'
        )
      ).toEqual({ width: 120, height: 80 });

      expect(
        extractSvgViewBoxDimensions("<svg viewBox='-10, -20, 450.5, 225.25'><rect /></svg>")
      ).toEqual({ width: 450.5, height: 225.25 });
    });

    it('ignores nested viewBox attributes and falls back to 800x600 when missing or invalid', () => {
      expect(
        extractSvgViewBoxDimensions('<svg><symbol viewBox="0 0 50 50"></symbol></svg>')
      ).toEqual({ width: 800, height: 600 });

      expect(extractSvgViewBoxDimensions('<svg viewBox="0 0 0 100"></svg>')).toEqual({
        width: 800,
        height: 600,
      });

      expect(extractSvgViewBoxDimensions('<svg viewBox="invalid"></svg>')).toEqual({
        width: 800,
        height: 600,
      });
    });
  });

  describe('computeScaledPngDimensions', () => {
    it('scales normal diagrams directly without clamping', () => {
      expect(computeScaledPngDimensions(100, 50, 1)).toEqual({ targetW: 100, targetH: 50 });
      expect(computeScaledPngDimensions(100, 50, 3)).toEqual({ targetW: 300, targetH: 150 });
      expect(computeScaledPngDimensions(100, 50, 10)).toEqual({ targetW: 1000, targetH: 500 });
    });

    it('clamps massive diagrams to MAX_CANVAS_AREA preserving aspect ratio', () => {
      const result = computeScaledPngDimensions(10000, 8000, 3);
      expect(result.targetW).toBeLessThanOrEqual(MAX_CANVAS_SIDE);
      expect(result.targetH).toBeLessThanOrEqual(MAX_CANVAS_SIDE);
      expect(result.targetW * result.targetH).toBeLessThanOrEqual(MAX_CANVAS_AREA);
      expect(result.targetW / result.targetH).toBeCloseTo(10000 / 8000, 2);
    });

    it('clamps ultra-wide diagrams to MAX_CANVAS_SIDE preserving aspect ratio', () => {
      const result = computeScaledPngDimensions(20000, 1000, 2);
      expect(result.targetW).toBe(MAX_CANVAS_SIDE);
      expect(result.targetH).toBeLessThanOrEqual(MAX_CANVAS_SIDE);
      expect(result.targetW * result.targetH).toBeLessThanOrEqual(MAX_CANVAS_AREA);
      expect(result.targetW / result.targetH).toBeCloseTo(20, 1);
    });

    it('sanitizes non-positive or non-finite inputs to safe defaults', () => {
      expect(computeScaledPngDimensions(0, -10, Number.NaN)).toEqual({
        targetW: 800,
        targetH: 600,
      });
    });
  });

  describe('applyScaledSvgDimensions', () => {
    it('updates existing width and height on ONLY the opening <svg> tag while preserving viewBox and child tags', () => {
      const input =
        '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50" viewBox="0 0 100 50">' +
        '<rect width="10" height="20" stroke-width="2" />' +
        '</svg>';
      const output = applyScaledSvgDimensions(input, 300, 150);

      expect(output).toContain('width="300"');
      expect(output).toContain('height="150"');
      expect(output).toContain('viewBox="0 0 100 50"');
      expect(output).toContain('<rect width="10" height="20" stroke-width="2" />');
    });

    it('inserts width and height when the opening <svg> tag only has viewBox', () => {
      const input = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"><g /></svg>';
      const output = applyScaledSvgDimensions(input, 200, 100);

      expect(output).toMatch(/<svg\b[^>]*\bwidth="200"[^>]*>/);
      expect(output).toMatch(/<svg\b[^>]*\bheight="100"[^>]*>/);
      expect(output).toContain('viewBox="0 0 100 50"');
      expect(output).toContain('<g /></svg>');
    });

    it('strips max-width from the opening <svg> inline style while preserving other style declarations', () => {
      const onlyMaxWidth =
        '<svg viewBox="0 0 100 50" style="max-width: 100px;"><rect style="max-width: 20px;" /></svg>';
      const strippedOnly = applyScaledSvgDimensions(onlyMaxWidth, 300, 150);
      expect(strippedOnly).not.toMatch(/<svg[^>]*max-width/i);
      expect(strippedOnly).not.toMatch(/<svg[^>]*\sstyle=/i);
      expect(strippedOnly).toContain('<rect style="max-width: 20px;" />');

      const withOtherStyles =
        '<svg viewBox="0 0 100 50" style="max-width: 100px; background-color: rgb(255, 255, 255);"><g /></svg>';
      const preserved = applyScaledSvgDimensions(withOtherStyles, 300, 150);
      expect(preserved).not.toMatch(/<svg[^>]*max-width/i);
      expect(preserved).toMatch(/<svg[^>]*style="background-color: rgb\(255, 255, 255\);?"/);
    });
  });
});
