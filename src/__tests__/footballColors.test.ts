import {
  BORDS,
  FONDS_PAGE,
  NEUTRE_DOM,
  NEUTRE_EXT,
  SEUIL_DE,
  SEUIL_TEXTE,
  contrastRatio,
  deltaE76,
  normalizeHex,
  pickBorderColor,
  pickInkColor,
  pickTextColor,
  relativeLuminance,
  resolveMatchColors,
} from '../portals/football/colors';

describe('Football Colors Module', () => {
  describe('normalizeHex', () => {
    test('normalizes valid 6-char hex strings to lowercase', () => {
      expect(normalizeHex('#003496')).toBe('#003496');
      expect(normalizeHex('#AABBCC')).toBe('#aabbcc');
      expect(normalizeHex('#DeAdBe')).toBe('#deadbe');
    });

    test('rejects 3-char hex strings, strings with spaces, and invalid inputs', () => {
      expect(normalizeHex('#fff')).toBeNull();
      expect(normalizeHex('#ABC')).toBeNull();
      expect(normalizeHex(' #003496')).toBeNull();
      expect(normalizeHex('#003496 ')).toBeNull();
      expect(normalizeHex('003496')).toBeNull();
      expect(normalizeHex('#12345g')).toBeNull();
      expect(normalizeHex('#1234567')).toBeNull();
      expect(normalizeHex('')).toBeNull();
      expect(normalizeHex(null)).toBeNull();
      expect(normalizeHex(undefined)).toBeNull();
      expect(normalizeHex(123456)).toBeNull();
    });
  });

  describe('relativeLuminance & contrastRatio', () => {
    test('computes relativeLuminance for black, white, and mid colors', () => {
      expect(relativeLuminance('#000000')).toBeCloseTo(0, 6);
      expect(relativeLuminance('#ffffff')).toBeCloseTo(1, 6);
      const blueLum = relativeLuminance('#003496');
      expect(blueLum).toBeGreaterThan(0.04);
      expect(blueLum).toBeLessThan(0.85);
    });

    test('computes WCAG contrastRatio accurately', () => {
      expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
      expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 5);
      expect(contrastRatio('#003496', '#003496')).toBeCloseTo(1, 5);
      expect(contrastRatio('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
    });
  });

  describe('deltaE76', () => {
    test('returns 0 for identical colors and 100 for black vs white', () => {
      expect(deltaE76('#003496', '#003496')).toBeCloseTo(0, 6);
      expect(deltaE76('#000000', '#ffffff')).toBeCloseTo(100, 1);
    });

    test('distinguishes similar blues (< 25) from blue vs red (> 25)', () => {
      expect(deltaE76('#003496', '#0a3fa3')).toBeLessThan(SEUIL_DE);
      expect(deltaE76('#003496', '#dc2626')).toBeGreaterThan(SEUIL_DE);
    });
  });

  describe('pickTextColor', () => {
    test('picks white on dark backgrounds and black on light backgrounds', () => {
      expect(pickTextColor('#003496')).toBe('#ffffff');
      expect(pickTextColor('#000000')).toBe('#ffffff');
      expect(pickTextColor('#ffffff')).toBe('#000000');
      expect(pickTextColor('#fde047')).toBe('#000000');
    });
  });

  describe('pickBorderColor', () => {
    test('returns a border color from BORDS for extreme white and extreme black', () => {
      const whiteBorder = pickBorderColor('#ffffff');
      expect(whiteBorder).not.toBeNull();
      expect(BORDS).toContain(whiteBorder);

      const blackBorder = pickBorderColor('#000000');
      expect(blackBorder).not.toBeNull();
      expect(BORDS).toContain(blackBorder);
    });

    test('returns null for mid-luminance colors like #003496', () => {
      expect(pickBorderColor('#003496')).toBeNull();
      expect(pickBorderColor('#dc2626')).toBeNull();
    });
  });

  describe('pickInkColor', () => {
    test('always achieves WCAG contrast >= 4.5 against all FONDS_PAGE', () => {
      const samples = ['#000000', '#003496', '#151c28', '#dc2626', '#16a34a', '#ffffff', '#fde047'];
      for (const hex of samples) {
        const ink = pickInkColor(hex, FONDS_PAGE);
        expect(normalizeHex(ink)).not.toBeNull();
        for (const pageBg of FONDS_PAGE) {
          expect(contrastRatio(ink, pageBg)).toBeGreaterThanOrEqual(SEUIL_TEXTE);
        }
      }
    });
  });

  describe('resolveMatchColors', () => {
    test('keeps both team colors when there is no clash', () => {
      const resMaillot = resolveMatchColors(
        { maillot: '#003496', principale: '#111111' },
        { maillot: '#dc2626', principale: '#222222', secondaire: '#ffffff' },
      );
      expect(resMaillot.conflit).toBe(false);
      expect(resMaillot.dom.fond).toBe('#003496');
      expect(resMaillot.dom.source).toBe('maillot');
      expect(resMaillot.ext.fond).toBe('#dc2626');
      expect(resMaillot.ext.source).toBe('maillot');

      const resClub = resolveMatchColors(
        { principale: '#003496' },
        { principale: '#fde047' },
      );
      expect(resClub.conflit).toBe(false);
      expect(resClub.dom.fond).toBe('#003496');
      expect(resClub.dom.source).toBe('club');
      expect(resClub.ext.fond).toBe('#fde047');
      expect(resClub.ext.source).toBe('club');
    });

    test('resolves clash by switching away to secondaire while home never changes', () => {
      const res = resolveMatchColors(
        { maillot: '#003496', secondaire: '#ffffff' },
        { maillot: '#0a3fa3', secondaire: '#fde047' },
      );
      expect(res.conflit).toBe(true);
      expect(res.dom.fond).toBe('#003496');
      expect(res.dom.source).toBe('maillot');
      expect(res.ext.fond).toBe('#fde047');
      expect(res.ext.source).toBe('secondaire');
    });

    test('resolves clash to neutral fallback when secondaire also clashes or is missing', () => {
      // Missing secondaire
      const resMissing = resolveMatchColors(
        { maillot: '#003496' },
        { maillot: '#05389c' },
      );
      expect(resMissing.conflit).toBe(true);
      expect(resMissing.dom.fond).toBe('#003496');
      expect(resMissing.dom.source).toBe('maillot');
      expect(resMissing.ext.fond).toBe(NEUTRE_EXT);
      expect(resMissing.ext.source).toBe('neutre');

      // Clashing secondaire
      const resClashingSec = resolveMatchColors(
        { maillot: '#003496' },
        { maillot: '#05389c', secondaire: '#0a3fa3' },
      );
      expect(resClashingSec.conflit).toBe(true);
      expect(resClashingSec.dom.fond).toBe('#003496');
      expect(resClashingSec.ext.fond).toBe(NEUTRE_EXT);
      expect(resClashingSec.ext.source).toBe('neutre');

      // When home clashes with NEUTRE_EXT, away falls back to NEUTRE_DOM
      const resHomeRed = resolveMatchColors(
        { maillot: '#f43f5e' },
        { maillot: '#f03e5c' },
      );
      expect(resHomeRed.conflit).toBe(true);
      expect(resHomeRed.dom.fond).toBe('#f43f5e');
      expect(resHomeRed.ext.fond).toBe(NEUTRE_DOM);
      expect(resHomeRed.ext.source).toBe('neutre');
    });

    test('falls back cleanly to NEUTRE_DOM and NEUTRE_EXT when colors are missing', () => {
      const res = resolveMatchColors(null, undefined);
      expect(res.conflit).toBe(false);
      expect(res.dom.fond).toBe(NEUTRE_DOM);
      expect(res.dom.source).toBe('neutre');
      expect(res.ext.fond).toBe(NEUTRE_EXT);
      expect(res.ext.source).toBe('neutre');
    });
  });
});
