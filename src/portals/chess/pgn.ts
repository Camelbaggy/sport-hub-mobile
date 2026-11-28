/**
 * Chess PGN parser, FEN parser, lightweight legal move engine,
 * board snapshot builder, and Lichess evaluation/clock formatting helpers.
 */

import type {
  BoardGrid,
  BoardSnapshot,
  BoardSquare,
  ChessGameResult,
  ChessMove,
  ChessMoveQuality,
  ParsedPgnGame,
  PieceCode,
} from './types';

export const INITIAL_FEN =
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

type Color = 'w' | 'b';
type PieceType = 'P' | 'N' | 'B' | 'R' | 'Q' | 'K';

interface BoardState {
  grid: BoardGrid;
  turn: Color;
  castling: string;
  ep: BoardSquare | null;
}

interface AppliedMove {
  state: BoardState;
  from: BoardSquare;
  to: BoardSquare;
  uci: string;
}

const VALID_PIECES = new Set<string>([
  'P',
  'N',
  'B',
  'R',
  'Q',
  'K',
  'p',
  'n',
  'b',
  'r',
  'q',
  'k',
]);

const KNIGHT_OFFSETS: readonly [number, number][] = [
  [-2, -1],
  [-2, 1],
  [-1, -2],
  [-1, 2],
  [1, -2],
  [1, 2],
  [2, -1],
  [2, 1],
];

const BISHOP_DIRS: readonly [number, number][] = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];

const ROOK_DIRS: readonly [number, number][] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

const KING_OFFSETS: readonly [number, number][] = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
];

function cloneGrid(grid: BoardGrid): BoardGrid {
  return grid.map((row) => row.slice());
}

function inBounds(row: number, col: number): boolean {
  return row >= 0 && row < 8 && col >= 0 && col < 8;
}

function squareToCoords(sq: string): BoardSquare | null {
  if (sq.length !== 2) return null;
  const col = sq.charCodeAt(0) - 97;
  const rank = sq.charCodeAt(1) - 48;
  if (col < 0 || col > 7 || rank < 1 || rank > 8) return null;
  return { row: 8 - rank, col };
}

function coordsToSquare(sq: BoardSquare): string {
  return String.fromCharCode(97 + sq.col) + String(8 - sq.row);
}

function isWhitePiece(piece: PieceCode | null): boolean {
  return piece !== null && piece === piece.toUpperCase();
}

function isColorPiece(piece: PieceCode | null, color: Color): boolean {
  if (piece === null) return false;
  return color === 'w'
    ? piece === piece.toUpperCase()
    : piece === piece.toLowerCase();
}

function getPieceType(piece: PieceCode): PieceType {
  return piece.toUpperCase() as PieceType;
}

function makePiece(type: PieceType, color: Color): PieceCode {
  return (color === 'w' ? type : type.toLowerCase()) as PieceCode;
}

function findKing(grid: BoardGrid, color: Color): BoardSquare | null {
  const target: PieceCode = color === 'w' ? 'K' : 'k';
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      if (grid[row][col] === target) {
        return { row, col };
      }
    }
  }
  return null;
}

function isSquareAttacked(
  grid: BoardGrid,
  sq: BoardSquare,
  byColor: Color
): boolean {
  const pawnPiece: PieceCode = byColor === 'w' ? 'P' : 'p';
  const knightPiece: PieceCode = byColor === 'w' ? 'N' : 'n';
  const bishopPiece: PieceCode = byColor === 'w' ? 'B' : 'b';
  const rookPiece: PieceCode = byColor === 'w' ? 'R' : 'r';
  const queenPiece: PieceCode = byColor === 'w' ? 'Q' : 'q';
  const kingPiece: PieceCode = byColor === 'w' ? 'K' : 'k';

  // Pawn attacks: white pawns attack upwards (row - 1), so attacker sits at sq.row + 1
  const pawnRow = byColor === 'w' ? sq.row + 1 : sq.row - 1;
  if (pawnRow >= 0 && pawnRow < 8) {
    if (sq.col - 1 >= 0 && grid[pawnRow][sq.col - 1] === pawnPiece) return true;
    if (sq.col + 1 < 8 && grid[pawnRow][sq.col + 1] === pawnPiece) return true;
  }

  // Knight attacks
  for (const [dr, dc] of KNIGHT_OFFSETS) {
    const r = sq.row + dr;
    const c = sq.col + dc;
    if (inBounds(r, c) && grid[r][c] === knightPiece) return true;
  }

  // King attacks
  for (const [dr, dc] of KING_OFFSETS) {
    const r = sq.row + dr;
    const c = sq.col + dc;
    if (inBounds(r, c) && grid[r][c] === kingPiece) return true;
  }

  // Diagonal rays (bishop / queen)
  for (const [dr, dc] of BISHOP_DIRS) {
    let r = sq.row + dr;
    let c = sq.col + dc;
    while (inBounds(r, c)) {
      const p = grid[r][c];
      if (p !== null) {
        if (p === bishopPiece || p === queenPiece) return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }

  // Orthogonal rays (rook / queen)
  for (const [dr, dc] of ROOK_DIRS) {
    let r = sq.row + dr;
    let c = sq.col + dc;
    while (inBounds(r, c)) {
      const p = grid[r][c];
      if (p !== null) {
        if (p === rookPiece || p === queenPiece) return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }

  return false;
}

function isInCheck(grid: BoardGrid, color: Color): boolean {
  const kingSq = findKing(grid, color);
  if (!kingSq) return false;
  return isSquareAttacked(grid, kingSq, color === 'w' ? 'b' : 'w');
}

function isPathClear(grid: BoardGrid, from: BoardSquare, to: BoardSquare): boolean {
  const dr = Math.sign(to.row - from.row);
  const dc = Math.sign(to.col - from.col);
  let r = from.row + dr;
  let c = from.col + dc;
  while (r !== to.row || c !== to.col) {
    if (!inBounds(r, c) || grid[r][c] !== null) return false;
    r += dr;
    c += dc;
  }
  return true;
}

function stripCastlingChars(castling: string, chars: string): string {
  let next = castling;
  for (const ch of chars) {
    next = next.replace(ch, '');
  }
  return next.length > 0 ? next : '-';
}

function executeMove(
  state: BoardState,
  from: BoardSquare,
  to: BoardSquare,
  promo?: PieceType
): AppliedMove | null {
  const piece = state.grid[from.row][from.col];
  if (!piece) return null;

  const color: Color = isWhitePiece(piece) ? 'w' : 'b';
  const pType = getPieceType(piece);
  const grid = cloneGrid(state.grid);

  // En passant capture: pawn moves diagonally onto an empty square
  if (pType === 'P' && from.col !== to.col && grid[to.row][to.col] === null) {
    grid[from.row][to.col] = null;
  }

  // Castling rook movement
  if (pType === 'K' && Math.abs(to.col - from.col) === 2) {
    if (to.col === 6) {
      grid[from.row][5] = grid[from.row][7];
      grid[from.row][7] = null;
    } else if (to.col === 2) {
      grid[from.row][3] = grid[from.row][0];
      grid[from.row][0] = null;
    }
  }

  const placedPiece: PieceCode =
    promo && pType === 'P' ? makePiece(promo, color) : piece;

  grid[to.row][to.col] = placedPiece;
  grid[from.row][from.col] = null;

  // Update en passant square
  let ep: BoardSquare | null = null;
  if (pType === 'P' && Math.abs(to.row - from.row) === 2) {
    ep = { row: (from.row + to.row) / 2, col: from.col };
  }

  // Update castling rights
  let castling = state.castling;
  if (pType === 'K') {
    castling = stripCastlingChars(castling, color === 'w' ? 'KQ' : 'kq');
  }
  if ((from.row === 7 && from.col === 7) || (to.row === 7 && to.col === 7)) {
    castling = stripCastlingChars(castling, 'K');
  }
  if ((from.row === 7 && from.col === 0) || (to.row === 7 && to.col === 0)) {
    castling = stripCastlingChars(castling, 'Q');
  }
  if ((from.row === 0 && from.col === 7) || (to.row === 0 && to.col === 7)) {
    castling = stripCastlingChars(castling, 'k');
  }
  if ((from.row === 0 && from.col === 0) || (to.row === 0 && to.col === 0)) {
    castling = stripCastlingChars(castling, 'q');
  }

  const uci =
    coordsToSquare(from) +
    coordsToSquare(to) +
    (promo && pType === 'P' ? promo.toLowerCase() : '');

  return {
    state: {
      grid,
      turn: color === 'w' ? 'b' : 'w',
      castling,
      ep,
    },
    from,
    to,
    uci,
  };
}

function applyUciMove(state: BoardState, uci: string): AppliedMove | null {
  const trimmed = uci.trim();
  if (!/^[a-h][1-8][a-h][1-8][qrbnQRBN]?$/.test(trimmed)) return null;

  const from = squareToCoords(trimmed.slice(0, 2));
  const to = squareToCoords(trimmed.slice(2, 4));
  if (!from || !to) return null;

  const piece = state.grid[from.row][from.col];
  if (!isColorPiece(piece, state.turn)) return null;

  const promo =
    trimmed.length === 5
      ? (trimmed[4].toUpperCase() as PieceType)
      : undefined;

  const res = executeMove(state, from, to, promo);
  if (!res) return null;
  if (isInCheck(res.state.grid, state.turn)) return null;
  return res;
}

function canPieceReach(
  state: BoardState,
  from: BoardSquare,
  to: BoardSquare,
  pType: PieceType,
  isCapture: boolean
): boolean {
  const { grid, turn, ep } = state;
  const target = grid[to.row][to.col];
  if (isColorPiece(target, turn)) return false;

  const dr = to.row - from.row;
  const dc = to.col - from.col;

  switch (pType) {
    case 'P': {
      const dir = turn === 'w' ? -1 : 1;
      const startRow = turn === 'w' ? 6 : 1;
      if (dc === 0) {
        if (isCapture || target !== null) return false;
        if (dr === dir) return true;
        if (
          from.row === startRow &&
          dr === 2 * dir &&
          grid[from.row + dir][from.col] === null
        ) {
          return true;
        }
        return false;
      }
      if (Math.abs(dc) === 1 && dr === dir) {
        if (target !== null) return true;
        if (ep && ep.row === to.row && ep.col === to.col) return true;
        // Fallback if FEN omitted en passant square
        if (
          isCapture &&
          target === null &&
          isColorPiece(grid[from.row][to.col], turn === 'w' ? 'b' : 'w') &&
          getPieceType(grid[from.row][to.col] as PieceCode) === 'P'
        ) {
          return true;
        }
        return false;
      }
      return false;
    }

    case 'N':
      return (
        (Math.abs(dr) === 2 && Math.abs(dc) === 1) ||
        (Math.abs(dr) === 1 && Math.abs(dc) === 2)
      );

    case 'B':
      return Math.abs(dr) === Math.abs(dc) && dr !== 0 && isPathClear(grid, from, to);

    case 'R':
      return (dr === 0 || dc === 0) && (dr !== 0 || dc !== 0) && isPathClear(grid, from, to);

    case 'Q':
      return (
        ((Math.abs(dr) === Math.abs(dc) && dr !== 0) ||
          ((dr === 0 || dc === 0) && (dr !== 0 || dc !== 0))) &&
        isPathClear(grid, from, to)
      );

    case 'K':
      return Math.abs(dr) <= 1 && Math.abs(dc) <= 1 && (dr !== 0 || dc !== 0);
  }
}

function applySanMove(state: BoardState, rawSan: string): AppliedMove | null {
  const cleaned = rawSan
    .trim()
    .replace(/[+#!?‼⁇⁉⁈]+$/g, '')
    .replace(/\s*e\.p\.$/i, '');

  if (!cleaned) return null;

  // Castling
  if (/^(?:O-O|0-0)$/i.test(cleaned)) {
    const row = state.turn === 'w' ? 7 : 0;
    const from: BoardSquare = { row, col: 4 };
    const to: BoardSquare = { row, col: 6 };
    const piece = state.grid[row][4];
    if (!isColorPiece(piece, state.turn) || getPieceType(piece as PieceCode) !== 'K') {
      return null;
    }
    const res = executeMove(state, from, to);
    if (!res || isInCheck(res.state.grid, state.turn)) return null;
    return res;
  }

  if (/^(?:O-O-O|0-0-0)$/i.test(cleaned)) {
    const row = state.turn === 'w' ? 7 : 0;
    const from: BoardSquare = { row, col: 4 };
    const to: BoardSquare = { row, col: 2 };
    const piece = state.grid[row][4];
    if (!isColorPiece(piece, state.turn) || getPieceType(piece as PieceCode) !== 'K') {
      return null;
    }
    const res = executeMove(state, from, to);
    if (!res || isInCheck(res.state.grid, state.turn)) return null;
    return res;
  }

  const match = cleaned.match(
    /^([NBRQK])?([a-h])?([1-8])?(x)?([a-h][1-8])(?:=?([NBRQnbrq]))?$/
  );
  if (!match) return null;

  const pType: PieceType = (match[1] as PieceType | undefined) ?? 'P';
  const disambigFile =
    match[2] !== undefined ? match[2].charCodeAt(0) - 97 : null;
  const disambigRank =
    match[3] !== undefined ? 8 - Number(match[3]) : null;
  const isCapture = match[4] === 'x';
  const to = squareToCoords(match[5]);
  const promo = match[6]
    ? (match[6].toUpperCase() as PieceType)
    : undefined;

  if (!to) return null;

  const targetPiece = makePiece(pType, state.turn);

  for (let row = 0; row < 8; row++) {
    if (disambigRank !== null && row !== disambigRank) continue;
    for (let col = 0; col < 8; col++) {
      if (disambigFile !== null && col !== disambigFile) continue;
      if (state.grid[row][col] !== targetPiece) continue;

      const from: BoardSquare = { row, col };
      if (!canPieceReach(state, from, to, pType, isCapture)) continue;

      const res = executeMove(state, from, to, promo);
      if (!res) continue;
      if (isInCheck(res.state.grid, state.turn)) continue;

      return res;
    }
  }

  return null;
}

export function parseFen(fen: string): {
  grid: BoardGrid;
  turn: 'w' | 'b';
  castling: string;
  ep: BoardSquare | null;
} {
  const parts = fen.trim().split(/\s+/);
  const placement = parts[0] ?? '';
  const rankStrs = placement.split('/');
  const grid: BoardGrid = [];

  for (let r = 0; r < 8; r++) {
    const row: (PieceCode | null)[] = [];
    const rankStr = rankStrs[r] ?? '';
    for (let i = 0; i < rankStr.length && row.length < 8; i++) {
      const ch = rankStr[i];
      if (ch >= '1' && ch <= '8') {
        const count = Number(ch);
        for (let k = 0; k < count && row.length < 8; k++) {
          row.push(null);
        }
      } else if (VALID_PIECES.has(ch)) {
        row.push(ch as PieceCode);
      }
    }
    while (row.length < 8) {
      row.push(null);
    }
    grid.push(row);
  }

  const turn: 'w' | 'b' = parts[1] === 'b' ? 'b' : 'w';
  const castling = parts[2] && parts[2].length > 0 ? parts[2] : '-';
  const ep = parts[3] && parts[3] !== '-' ? squareToCoords(parts[3]) : null;

  return { grid, turn, castling, ep };
}

export function createInitialBoard(): BoardGrid {
  return parseFen(INITIAL_FEN).grid;
}

export function buildBoardSnapshots(
  moves: ChessMove[],
  startFen?: string
): BoardSnapshot[] {
  let state: BoardState = parseFen(startFen ?? INITIAL_FEN);
  const snapshots: BoardSnapshot[] = [
    {
      grid: cloneGrid(state.grid),
      lastMove: null,
      ply: 0,
    },
  ];

  for (let idx = 0; idx < moves.length; idx++) {
    const move = moves[idx];
    let applied: AppliedMove | null = null;

    if (move.u) {
      applied = applyUciMove(state, move.u);
    }
    if (!applied && move.s) {
      applied = applySanMove(state, move.s);
    }

    if (applied) {
      state = applied.state;
      snapshots.push({
        grid: cloneGrid(state.grid),
        lastMove: { from: applied.from, to: applied.to },
        ply: idx + 1,
        move,
      });
    } else {
      snapshots.push({
        grid: cloneGrid(state.grid),
        lastMove: null,
        ply: idx + 1,
        move,
      });
    }
  }

  return snapshots;
}

function parseCommentIntoMove(comment: string, move: ChessMove): void {
  // Mate evaluation: [%eval #3] or [%eval #-2]
  const mateMatch = comment.match(/\[%eval\s+#([+-]?\d+)\]/);
  if (mateMatch) {
    move.m = parseInt(mateMatch[1], 10);
  } else {
    // Centipawn evaluation: [%eval +1.25] or [%eval -0.40]
    const evalMatch = comment.match(/\[%eval\s+([+-]?\d+(?:\.\d+)?)\]/);
    if (evalMatch) {
      const val = parseFloat(evalMatch[1]);
      if (!Number.isNaN(val)) {
        move.e = Math.round(val * 100);
      }
    }
  }

  // Clock: [%clk H:MM:SS] or [%clk H:MM:SS.d]
  const clkMatch = comment.match(
    /\[%clk\s+(\d+):(\d{1,2}):(\d{1,2}(?:\.\d+)?)\]/
  );
  if (clkMatch) {
    const h = parseInt(clkMatch[1], 10);
    const m = parseInt(clkMatch[2], 10);
    const s = parseFloat(clkMatch[3]);
    if (!Number.isNaN(h) && !Number.isNaN(m) && !Number.isNaN(s)) {
      move.c = Math.round(h * 3600 + m * 60 + s);
    }
  }
}

function isGameResult(token: string): token is ChessGameResult {
  return (
    token === '1-0' ||
    token === '0-1' ||
    token === '1/2-1/2' ||
    token === '*'
  );
}

export function parsePgnGame(rawPgn: string): ParsedPgnGame {
  const headers: Record<string, string> = {};
  const lines = rawPgn.split(/\r?\n/);
  const movetextLines: string[] = [];
  let inHeaders = true;

  for (const line of lines) {
    const trimmed = line.trim();
    if (inHeaders) {
      if (trimmed.length === 0) {
        continue;
      }
      const headerMatch = trimmed.match(
        /^\[([A-Za-z0-9_]+)\s+"((?:\\.|[^"\\])*)"\]$/
      );
      if (headerMatch) {
        const key = headerMatch[1];
        const value = headerMatch[2].replace(/\\(["\\])/g, '$1');
        headers[key] = value;
        continue;
      }
      inHeaders = false;
    }
    movetextLines.push(line);
  }

  const movetext = movetextLines.join('\n');
  const coups: ChessMove[] = [];
  let state: BoardState = parseFen(headers.FEN ?? INITIAL_FEN);
  let movetextResult: ChessGameResult | null = null;

  let i = 0;
  let variationDepth = 0;
  const len = movetext.length;

  while (i < len) {
    const ch = movetext[i];

    // Whitespace
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      i++;
      continue;
    }

    // Semicolon line comment
    if (ch === ';') {
      while (i < len && movetext[i] !== '\n') {
        i++;
      }
      continue;
    }

    // Brace comment { ... }
    if (ch === '{') {
      const start = i + 1;
      i++;
      while (i < len && movetext[i] !== '}') {
        i++;
      }
      const comment = movetext.slice(start, i);
      if (i < len && movetext[i] === '}') {
        i++;
      }
      if (variationDepth === 0 && coups.length > 0) {
        parseCommentIntoMove(comment, coups[coups.length - 1]);
      }
      continue;
    }

    // Variations
    if (ch === '(') {
      variationDepth++;
      i++;
      continue;
    }

    if (ch === ')') {
      if (variationDepth > 0) variationDepth--;
      i++;
      continue;
    }

    // Read token
    const start = i;
    while (
      i < len &&
      movetext[i] !== ' ' &&
      movetext[i] !== '\t' &&
      movetext[i] !== '\n' &&
      movetext[i] !== '\r' &&
      movetext[i] !== '{' &&
      movetext[i] !== '}' &&
      movetext[i] !== '(' &&
      movetext[i] !== ')' &&
      movetext[i] !== ';'
    ) {
      i++;
    }

    if (variationDepth > 0) continue;

    let token = movetext.slice(start, i);
    if (!token) continue;

    // Ignore NAGs ($1, $2, etc.) and standalone e.p. annotation
    if (/^\$\d+$/.test(token) || /^e\.p\.$/i.test(token)) continue;

    // Result token
    if (isGameResult(token)) {
      movetextResult = token;
      continue;
    }

    // Pure move number (1., 1..., ...)
    if (/^\d+\.+$/.test(token) || token === '...') continue;

    // Attached move number (1.e4, 1...c5)
    token = token.replace(/^\d+\.+/, '');
    if (!token) continue;

    if (isGameResult(token)) {
      movetextResult = token;
      continue;
    }

    const move: ChessMove = { s: token };
    const applied = applySanMove(state, token);
    if (applied) {
      move.u = applied.uci;
      state = applied.state;
    }
    coups.push(move);
  }

  const headerResult = headers.Result;
  const resultat: ChessGameResult = isGameResult(headerResult ?? '')
    ? (headerResult as ChessGameResult)
    : movetextResult ?? '*';

  return {
    headers,
    coups,
    resultat,
    nb_coups: Math.ceil(coups.length / 2),
    fen: headers.FEN,
  };
}

export function parsePgnMulti(pgnText: string, maxGames = 30): ParsedPgnGame[] {
  if (!pgnText || !pgnText.trim() || maxGames <= 0) return [];

  const chunks = pgnText.trim().split(/\r?\n\s*\r?\n(?=\[Event\s)/);
  const games: ParsedPgnGame[] = [];

  for (const chunk of chunks) {
    if (games.length >= maxGames) break;
    const trimmed = chunk.trim();
    if (!trimmed) continue;

    const parsed = parsePgnGame(trimmed);
    if (Object.keys(parsed.headers).length > 0 || parsed.coups.length > 0) {
      games.push(parsed);
    }
  }

  return games;
}

export function computeWinPercent(
  evalCp?: number | null,
  mate?: number | null
): number | null {
  if (mate !== null && mate !== undefined) {
    return mate > 0 ? 100 : mate < 0 ? 0 : 50;
  }
  if (evalCp === null || evalCp === undefined) {
    return null;
  }
  const cp = Math.max(-1000, Math.min(1000, evalCp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

export function formatEval(
  evalCp?: number | null,
  mate?: number | null
): string {
  if (mate !== null && mate !== undefined) {
    return mate > 0 ? `#${mate}` : `#-${Math.abs(mate)}`;
  }
  if (evalCp === null || evalCp === undefined) {
    return '—';
  }
  const val = evalCp / 100;
  const sign = val >= 0 ? '+' : '-';
  const formatted = Math.abs(val).toFixed(1).replace('.', ',');
  return `${sign}${formatted}`;
}

export function formatClock(seconds?: number | null): string {
  if (
    seconds === null ||
    seconds === undefined ||
    Number.isNaN(seconds) ||
    seconds < 0
  ) {
    return '—';
  }
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, '0');
  if (h > 0) {
    const mm = String(m).padStart(2, '0');
    return `${h}:${mm}:${ss}`;
  }
  return `${m}:${ss}`;
}

export function classifyMoveLoss(lossWp: number): ChessMoveQuality | null {
  if (lossWp >= 30) return 'gaffe';
  if (lossWp >= 20) return 'erreur';
  if (lossWp >= 10) return 'imprecision';
  return null;
}

export function buildWinCurveFromMoves(moves: ChessMove[]): (number | null)[] {
  return moves.map((m) => computeWinPercent(m.e, m.m));
}

export function getLastKnownClocks(
  moves: ChessMove[],
  plyIdx: number
): { white: number | null; black: number | null } {
  let white: number | null = null;
  let black: number | null = null;
  const limit = Math.min(Math.max(0, plyIdx), moves.length);

  for (let i = 0; i < limit; i++) {
    const clk = moves[i].c;
    if (typeof clk === 'number') {
      if (i % 2 === 0) {
        white = clk;
      } else {
        black = clk;
      }
    }
  }

  return { white, black };
}
