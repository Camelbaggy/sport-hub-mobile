import {
  INITIAL_FEN,
  buildBoardSnapshots,
  buildWinCurveFromMoves,
  classifyMoveLoss,
  computeWinPercent,
  createInitialBoard,
  formatClock,
  formatEval,
  getLastKnownClocks,
  parseFen,
  parsePgnGame,
  parsePgnMulti,
} from '../portals/chess/pgn';
import type { ChessMove } from '../portals/chess/types';

describe('Chess PGN & Board Engine Unit Tests', () => {
  describe('createInitialBoard & parseFen', () => {
    test('createInitialBoard returns the standard 8x8 starting position', () => {
      const grid = createInitialBoard();
      expect(grid).toHaveLength(8);
      expect(grid[0]).toEqual(['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r']);
      expect(grid[1]).toEqual(['p', 'p', 'p', 'p', 'p', 'p', 'p', 'p']);
      for (let r = 2; r <= 5; r++) {
        expect(grid[r]).toEqual([null, null, null, null, null, null, null, null]);
      }
      expect(grid[6]).toEqual(['P', 'P', 'P', 'P', 'P', 'P', 'P', 'P']);
      expect(grid[7]).toEqual(['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R']);
    });

    test('parseFen parses INITIAL_FEN with white to move, full castling, and no en passant', () => {
      const parsed = parseFen(INITIAL_FEN);
      expect(parsed.turn).toBe('w');
      expect(parsed.castling).toBe('KQkq');
      expect(parsed.ep).toBeNull();
      expect(parsed.grid[7][4]).toBe('K');
      expect(parsed.grid[0][4]).toBe('k');
    });

    test('parseFen parses a custom FEN with black to move, partial castling, and en passant square', () => {
      const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b Kq e3 2 3';
      const parsed = parseFen(fen);

      expect(parsed.turn).toBe('b');
      expect(parsed.castling).toBe('Kq');
      expect(parsed.ep).toEqual({ row: 5, col: 4 }); // e3 -> row 8-3=5, col 4
      expect(parsed.grid[0][1]).toBeNull(); // b8 empty
      expect(parsed.grid[2][2]).toBe('n'); // c6 black knight
      expect(parsed.grid[3][4]).toBe('p'); // e5 black pawn
      expect(parsed.grid[4][4]).toBe('P'); // e4 white pawn
      expect(parsed.grid[5][5]).toBe('N'); // f3 white knight
      expect(parsed.grid[7][6]).toBeNull(); // g1 empty
    });

    test('parseFen handles missing castling/ep fields gracefully', () => {
      const parsed = parseFen('4k3/8/8/8/8/8/8/4K3 w - - 0 1');
      expect(parsed.turn).toBe('w');
      expect(parsed.castling).toBe('-');
      expect(parsed.ep).toBeNull();
      expect(parsed.grid[0][4]).toBe('k');
      expect(parsed.grid[7][4]).toBe('K');
    });
  });

  describe('parsePgnGame & parsePgnMulti', () => {
    test('parses headers with escaped quotes, ignores variations, extracts eval/mate/clk, and populates UCI', () => {
      const rawPgn = [
        '[Event "Tata Steel \\"Masters\\" 2026"]',
        '[Site "Wijk aan Zee \\\\ NED"]',
        '[White "Carlsen, Magnus"]',
        '[Black "Firouzja, Alireza"]',
        '[Result "1-0"]',
        '',
        '1. e4 { [%eval +0.45] [%clk 1:29:30] } 1... e5 { [%eval -0.15] [%clk 1:30:00] }',
        '(1... c5 { [%eval +0.30] } 2. Nf3 (2. Nc3 Nc6) 2... d6)',
        '2. Qh5 $1 { [%eval #3] [%clk 1:28:10] } Nc6 { [%eval #-2] [%clk 1:27:05] }',
        '; trailing line comment ignored',
        '3. Bc4 Nf6 4. Qxf7# 1-0',
      ].join('\n');

      const game = parsePgnGame(rawPgn);

      expect(game.headers.Event).toBe('Tata Steel "Masters" 2026');
      expect(game.headers.Site).toBe('Wijk aan Zee \\ NED');
      expect(game.headers.White).toBe('Carlsen, Magnus');
      expect(game.headers.Black).toBe('Firouzja, Alireza');
      expect(game.resultat).toBe('1-0');
      expect(game.coups).toHaveLength(7);
      expect(game.nb_coups).toBe(4);

      expect(game.coups[0]).toEqual({
        s: 'e4',
        u: 'e2e4',
        e: 45,
        c: 5370,
      });
      expect(game.coups[1]).toEqual({
        s: 'e5',
        u: 'e7e5',
        e: -15,
        c: 5400,
      });
      expect(game.coups[2]).toEqual({
        s: 'Qh5',
        u: 'd1h5',
        m: 3,
        c: 5290,
      });
      expect(game.coups[2].e).toBeUndefined();
      expect(game.coups[3]).toEqual({
        s: 'Nc6',
        u: 'b8c6',
        m: -2,
        c: 5225,
      });
      expect(game.coups[4]).toMatchObject({ s: 'Bc4', u: 'f1c4' });
      expect(game.coups[5]).toMatchObject({ s: 'Nf6', u: 'g8f6' });
      expect(game.coups[6]).toMatchObject({ s: 'Qxf7#', u: 'h5f7' });
    });

    test('falls back to movetext result when Result header is absent', () => {
      const game = parsePgnGame('1.e4 c5 2.Nf3 d6 1/2-1/2');
      expect(game.resultat).toBe('1/2-1/2');
      expect(game.coups.map((m) => m.u)).toEqual(['e2e4', 'c7c5', 'g1f3', 'd7d6']);
      expect(game.nb_coups).toBe(2);
    });

    test('parsePgnMulti splits multiple games and respects maxGames cap', () => {
      const multiPgn = [
        '[Event "Round 1"]',
        '[White "A"]',
        '[Black "B"]',
        '[Result "1-0"]',
        '',
        '1. e4 e5 1-0',
        '',
        '[Event "Round 1"]',
        '[White "C"]',
        '[Black "D"]',
        '[Result "0-1"]',
        '',
        '1. d4 d5 0-1',
        '',
        '[Event "Round 1"]',
        '[White "E"]',
        '[Black "F"]',
        '[Result "*"]',
        '',
        '1. c4 Nf6 *',
      ].join('\n');

      const allGames = parsePgnMulti(multiPgn);
      expect(allGames).toHaveLength(3);
      expect(allGames.map((g) => g.headers.White)).toEqual(['A', 'C', 'E']);
      expect(allGames.map((g) => g.resultat)).toEqual(['1-0', '0-1', '*']);
      expect(allGames[2].coups[1].u).toBe('g8f6');

      const capped = parsePgnMulti(multiPgn, 2);
      expect(capped).toHaveLength(2);
      expect(capped.map((g) => g.headers.White)).toEqual(['A', 'C']);

      expect(parsePgnMulti(multiPgn, 0)).toEqual([]);
      expect(parsePgnMulti('   ')).toEqual([]);
    });
  });

  describe('buildBoardSnapshots', () => {
    test('replays UCI moves including castling and promotion', () => {
      const cleanFen = '6k1/4P3/8/8/8/8/8/4K2R w K - 0 1';
      const uciMoves: ChessMove[] = [
        { s: 'O-O', u: 'e1g1' },
        { s: 'Kh7', u: 'g8h7' },
        { s: 'e8=Q', u: 'e7e8q' },
      ];

      const snapshots = buildBoardSnapshots(uciMoves, cleanFen);
      expect(snapshots).toHaveLength(4);
      expect(snapshots[0].ply).toBe(0);
      expect(snapshots[0].lastMove).toBeNull();

      // After O-O (e1g1): king on g1 (7,6), rook on f1 (7,5)
      expect(snapshots[1].grid[7][6]).toBe('K');
      expect(snapshots[1].grid[7][5]).toBe('R');
      expect(snapshots[1].grid[7][4]).toBeNull();
      expect(snapshots[1].grid[7][7]).toBeNull();
      expect(snapshots[1].lastMove).toEqual({
        from: { row: 7, col: 4 },
        to: { row: 7, col: 6 },
      });

      // After e8=Q+ (e7e8q): white queen on e8 (0,4), e7 empty
      expect(snapshots[3].grid[0][4]).toBe('Q');
      expect(snapshots[3].grid[1][4]).toBeNull();
    });

    test('SAN fallback handles kingside (O-O) and queenside (O-O-O) castling', () => {
      const fen = 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1';
      const moves: ChessMove[] = [{ s: 'O-O' }, { s: 'O-O-O' }];

      const snapshots = buildBoardSnapshots(moves, fen);
      expect(snapshots).toHaveLength(3);

      // White kingside castling
      expect(snapshots[1].grid[7][6]).toBe('K');
      expect(snapshots[1].grid[7][5]).toBe('R');
      expect(snapshots[1].grid[7][4]).toBeNull();
      expect(snapshots[1].grid[7][7]).toBeNull();

      // Black queenside castling
      expect(snapshots[2].grid[0][2]).toBe('k');
      expect(snapshots[2].grid[0][3]).toBe('r');
      expect(snapshots[2].grid[0][4]).toBeNull();
      expect(snapshots[2].grid[0][0]).toBeNull();
    });

    test('SAN fallback handles en passant capture and removes the captured pawn', () => {
      const moves: ChessMove[] = [
        { s: 'e4' },
        { s: 'a6' },
        { s: 'e5' },
        { s: 'd5' },
        { s: 'exd6' },
      ];

      const snapshots = buildBoardSnapshots(moves);
      const afterEp = snapshots[5];

      expect(afterEp.grid[2][3]).toBe('P'); // d6 has white pawn
      expect(afterEp.grid[3][4]).toBeNull(); // e5 empty
      expect(afterEp.grid[3][3]).toBeNull(); // d5 captured black pawn removed
      expect(afterEp.lastMove).toEqual({
        from: { row: 3, col: 4 },
        to: { row: 2, col: 3 },
      });
    });

    test('SAN fallback handles pawn promotion (e8=Q)', () => {
      const fen = '7k/4P3/8/8/8/8/8/4K3 w - - 0 1';
      const snapshots = buildBoardSnapshots([{ s: 'e8=Q' }], fen);

      expect(snapshots[1].grid[0][4]).toBe('Q');
      expect(snapshots[1].grid[1][4]).toBeNull();
      expect(snapshots[1].lastMove).toEqual({
        from: { row: 1, col: 4 },
        to: { row: 0, col: 4 },
      });
    });

    test('SAN fallback handles file disambiguation (Nbd2) and rank disambiguation (R1e2)', () => {
      // Knights on b1 (7,1) and f3 (5,5) can both jump to d2 (6,3)
      const knightFen = '4k3/8/8/8/8/5N2/8/1N2K3 w - - 0 1';
      const knightSnaps = buildBoardSnapshots([{ s: 'Nbd2' }], knightFen);
      expect(knightSnaps[1].grid[6][3]).toBe('N');
      expect(knightSnaps[1].grid[7][1]).toBeNull(); // b1 moved
      expect(knightSnaps[1].grid[5][5]).toBe('N'); // f3 stayed

      // Rooks on e1 (7,4) and e5 (3,4) can both reach e2 (6,4)
      const rookFen = '7k/8/8/4R3/8/8/8/4R2K w - - 0 1';
      const rookSnaps = buildBoardSnapshots([{ s: 'R1e2' }], rookFen);
      expect(rookSnaps[1].grid[6][4]).toBe('R');
      expect(rookSnaps[1].grid[7][4]).toBeNull(); // e1 moved
      expect(rookSnaps[1].grid[3][4]).toBe('R'); // e5 stayed
    });

    test('SAN fallback resolves pin disambiguation by rejecting pinned piece', () => {
      // White king on e1 (7,4), black rook on e8 (0,4) pins white knight on e2 (6,4).
      // Unpinned white knight on b1 (7,1) can also move to c3 or d2; both b1 and e2 can reach c3?
      // Wait: e2 (6,4) -> c3 (5,2): dr=-1, dc=-2 (knight move!). b1 (7,1) -> c3 (5,2): dr=-2, dc=+1 (knight move!).
      // Moving e2 knight exposes king on e1 to black rook on e8, so only b1->c3 is legal.
      const pinnedFen = '4r2k/8/8/8/8/8/4N3/1N2K3 w - - 0 1';
      const snapshots = buildBoardSnapshots([{ s: 'Nc3' }], pinnedFen);

      expect(snapshots[1].grid[5][2]).toBe('N'); // c3 occupied
      expect(snapshots[1].grid[7][1]).toBeNull(); // b1 moved
      expect(snapshots[1].grid[6][4]).toBe('N'); // e2 pinned knight stayed
      expect(snapshots[1].lastMove).toEqual({
        from: { row: 7, col: 1 },
        to: { row: 5, col: 2 },
      });
    });
  });

  describe('computeWinPercent & buildWinCurveFromMoves', () => {
    test('returns 50 for 0 cp and symmetric values for positive/negative cp', () => {
      expect(computeWinPercent(0)).toBeCloseTo(50, 5);
      const pos = computeWinPercent(200);
      const neg = computeWinPercent(-200);
      expect(pos).not.toBeNull();
      expect(neg).not.toBeNull();
      expect(pos as number).toBeGreaterThan(50);
      expect(neg as number).toBeLessThan(50);
      expect((pos as number) + (neg as number)).toBeCloseTo(100, 5);
    });

    test('clamps centipawn values at ±1000', () => {
      expect(computeWinPercent(1000)).toBeCloseTo(computeWinPercent(5000) as number, 10);
      expect(computeWinPercent(-1000)).toBeCloseTo(computeWinPercent(-9999) as number, 10);
    });

    test('handles mate scores and null/undefined', () => {
      expect(computeWinPercent(null, 3)).toBe(100);
      expect(computeWinPercent(100, -2)).toBe(0);
      expect(computeWinPercent(null, 0)).toBe(50);
      expect(computeWinPercent(null, null)).toBeNull();
      expect(computeWinPercent(undefined, undefined)).toBeNull();
    });

    test('buildWinCurveFromMoves maps each move eval/mate to win percent', () => {
      const curve = buildWinCurveFromMoves([
        { s: 'e4', e: 0 },
        { s: 'e5', m: 2 },
        { s: 'Nf3', m: -1 },
        { s: 'Nc6' },
      ]);
      expect(curve[0]).toBeCloseTo(50, 5);
      expect(curve[1]).toBe(100);
      expect(curve[2]).toBe(0);
      expect(curve[3]).toBeNull();
    });
  });

  describe('formatEval', () => {
    test('formats positive/negative centipawns with French comma, mate scores, and em-dash', () => {
      expect(formatEval(120)).toBe('+1,2');
      expect(formatEval(-50)).toBe('-0,5');
      expect(formatEval(0)).toBe('+0,0');
      expect(formatEval(null, 3)).toBe('#3');
      expect(formatEval(null, -2)).toBe('#-2');
      expect(formatEval(null, null)).toBe('—');
      expect(formatEval(undefined, undefined)).toBe('—');
    });
  });

  describe('formatClock', () => {
    test('formats H:MM:SS, M:SS, and em-dash for invalid inputs', () => {
      expect(formatClock(5370)).toBe('1:29:30');
      expect(formatClock(3605)).toBe('1:00:05');
      expect(formatClock(125)).toBe('2:05');
      expect(formatClock(0)).toBe('0:00');
      expect(formatClock(null)).toBe('—');
      expect(formatClock(undefined)).toBe('—');
      expect(formatClock(-10)).toBe('—');
      expect(formatClock(Number.NaN)).toBe('—');
    });
  });

  describe('classifyMoveLoss', () => {
    test('classifies gaffe, erreur, imprecision, and null thresholds accurately', () => {
      expect(classifyMoveLoss(30)).toBe('gaffe');
      expect(classifyMoveLoss(45.5)).toBe('gaffe');
      expect(classifyMoveLoss(29.9)).toBe('erreur');
      expect(classifyMoveLoss(20)).toBe('erreur');
      expect(classifyMoveLoss(19.9)).toBe('imprecision');
      expect(classifyMoveLoss(10)).toBe('imprecision');
      expect(classifyMoveLoss(9.9)).toBeNull();
      expect(classifyMoveLoss(0)).toBeNull();
      expect(classifyMoveLoss(-5)).toBeNull();
    });
  });

  describe('getLastKnownClocks', () => {
    test('tracks white (even ply) and black (odd ply) clocks independently across plies', () => {
      const moves: ChessMove[] = [
        { s: 'e4', c: 5400 }, // ply 0 (white)
        { s: 'e5', c: 5380 }, // ply 1 (black)
        { s: 'Nf3', c: 5320 }, // ply 2 (white)
        { s: 'Nc6' }, // ply 3 (black, no clock)
        { s: 'Bb5' }, // ply 4 (white, no clock)
        { s: 'a6', c: 5200 }, // ply 5 (black)
      ];

      expect(getLastKnownClocks(moves, 0)).toEqual({ white: null, black: null });
      expect(getLastKnownClocks(moves, 1)).toEqual({ white: 5400, black: null });
      expect(getLastKnownClocks(moves, 2)).toEqual({ white: 5400, black: 5380 });
      expect(getLastKnownClocks(moves, 3)).toEqual({ white: 5320, black: 5380 });
      expect(getLastKnownClocks(moves, 4)).toEqual({ white: 5320, black: 5380 });
      expect(getLastKnownClocks(moves, 6)).toEqual({ white: 5320, black: 5200 });
      // Clamps out-of-range plyIdx
      expect(getLastKnownClocks(moves, 99)).toEqual({ white: 5320, black: 5200 });
      expect(getLastKnownClocks(moves, -3)).toEqual({ white: null, black: null });
    });
  });
});
