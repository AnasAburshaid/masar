export type TableAlignment = 'left' | 'center' | 'right';

export interface ParsedTableBlock {
  headers: string[];
  alignments: TableAlignment[];
  rows: string[][];
  nextIndex: number;
}

/**
 * Split a Markdown pipe-table row into trimmed cell strings.
 * Preserves escaped pipes (`\|`) and pipes inside backtick inline code spans.
 */
export function splitTableRow(line: string): string[] {
  let content = line.trim();
  if (content.startsWith('|')) {
    content = content.slice(1);
  }
  if (content.endsWith('|') && !content.endsWith('\\|')) {
    content = content.slice(0, -1);
  }

  const cells: string[] = [];
  let current = '';
  let inBackticks = false;

  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    const next = content[i + 1];

    if (ch === '\\' && next === '|' && !inBackticks) {
      current += '|';
      i++;
      continue;
    }

    if (ch === '`') {
      inBackticks = !inBackticks;
      current += ch;
      continue;
    }

    if (ch === '|' && !inBackticks) {
      cells.push(current.trim());
      current = '';
      continue;
    }

    current += ch;
  }

  cells.push(current.trim());
  return cells;
}

/**
 * Determine whether parsed cells represent a GFM table separator row (e.g., `| :--- | :---: | ---: |`).
 */
export function isTableSeparatorRow(cells: string[]): boolean {
  if (cells.length === 0) return false;
  let hasDashCell = false;

  for (const rawCell of cells) {
    const cell = rawCell.trim();
    if (!cell) {
      // Allow trailing/leading empty cell only if another cell exists, reject all-empty
      continue;
    }
    if (!/^:?-{1,}:?$/.test(cell)) {
      return false;
    }
    if (cells.length === 1 && !/^:?-{2,}:?$/.test(cell)) {
      return false;
    }
    hasDashCell = true;
  }

  return hasDashCell;
}

/**
 * Parse GFM column alignment from a separator cell.
 */
export function parseTableAlignment(cell: string): TableAlignment {
  const trimmed = cell.trim();
  const startsColon = trimmed.startsWith(':');
  const endsColon = trimmed.endsWith(':');
  if (startsColon && endsColon) return 'center';
  if (endsColon) return 'right';
  return 'left';
}

function normalizeRowCells(cells: string[], columnCount: number): string[] {
  if (cells.length === columnCount) {
    return cells;
  }
  if (cells.length < columnCount) {
    return [...cells, ...Array<string>(columnCount - cells.length).fill('')];
  }
  return [
    ...cells.slice(0, columnCount - 1),
    cells.slice(columnCount - 1).join(' | '),
  ];
}

/**
 * Attempt to parse a Markdown pipe table starting at `startIndex`.
 * Returns `null` if the lines at `startIndex` do not form a valid table.
 */
export function consumeTableBlock(
  lines: string[],
  startIndex: number
): ParsedTableBlock | null {
  const firstLine = lines[startIndex]?.trim() ?? '';
  if (!firstLine.includes('|')) {
    return null;
  }

  const secondLine = lines[startIndex + 1]?.trim() ?? '';
  const firstCells = splitTableRow(firstLine);
  const secondCells = secondLine.includes('|') ? splitTableRow(secondLine) : [];
  const hasSeparator = secondCells.length > 0 && isTableSeparatorRow(secondCells);

  const looksLikeOuterPipedTable =
    firstLine.startsWith('|') &&
    firstLine.endsWith('|') &&
    secondLine.startsWith('|') &&
    firstCells.length >= 2;

  if (!hasSeparator && !looksLikeOuterPipedTable) {
    return null;
  }

  if (hasSeparator && firstCells.length < 2 && !firstLine.startsWith('|')) {
    return null;
  }

  const tableLines: string[] = [];
  let cursor = startIndex;
  while (cursor < lines.length) {
    const trimmed = lines[cursor].trim();
    if (!trimmed || trimmed.startsWith('```') || !trimmed.includes('|')) {
      break;
    }
    tableLines.push(lines[cursor]);
    cursor++;
  }

  if (tableLines.length < 2) {
    return null;
  }

  const headers = splitTableRow(tableLines[0]);
  if (headers.length === 0) {
    return null;
  }

  const maybeSepCells = splitTableRow(tableLines[1]);
  const secondIsSep = isTableSeparatorRow(maybeSepCells);

  const alignments: TableAlignment[] = headers.map((_, idx) =>
    secondIsSep && maybeSepCells[idx] ? parseTableAlignment(maybeSepCells[idx]) : 'left'
  );

  const rawBodyLines = secondIsSep ? tableLines.slice(2) : tableLines.slice(1);
  const rows = rawBodyLines.map((rowLine) =>
    normalizeRowCells(splitTableRow(rowLine), headers.length)
  );

  return {
    headers,
    alignments,
    rows,
    nextIndex: cursor,
  };
}
