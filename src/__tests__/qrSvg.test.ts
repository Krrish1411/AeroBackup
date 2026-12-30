import { describe, expect, it } from 'vitest';
import { encodeQrMatrix, qrMatrixToSvgPath } from '../lib/qrSvg';

describe('qrSvg', () => {
  it('encodes typical LAN URL into a valid square matrix with 7x7 finder corners', () => {
    const matrix = encodeQrMatrix('http://192.168.1.42:47821/');
    const n = matrix.length;
    expect(n).toBeGreaterThanOrEqual(25);
    expect(matrix[0].length).toBe(n);

    // Top-left finder corners are dark
    expect(matrix[0][0]).toBe(true);
    expect(matrix[0][6]).toBe(true);
    expect(matrix[6][0]).toBe(true);
    expect(matrix[6][6]).toBe(true);
    // Center of top-left finder is dark
    expect(matrix[3][3]).toBe(true);
    // Top-right & bottom-left finder corners are dark
    expect(matrix[0][n - 1]).toBe(true);
    expect(matrix[n - 1][0]).toBe(true);

    const svg = qrMatrixToSvgPath(matrix, 4);
    expect(svg.size).toBe(n + 8);
    expect(svg.viewBox).toBe(`0 0 ${n + 8} ${n + 8}`);
    expect(svg.path.length).toBeGreaterThan(50);
  });

  it('handles both short and longer private LAN URLs', () => {
    expect(() => encodeQrMatrix('http://10.0.0.2:47821/')).not.toThrow();
    expect(() => encodeQrMatrix('http://192.168.100.244:47821/')).not.toThrow();
  });
});
