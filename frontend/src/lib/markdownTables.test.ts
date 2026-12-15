import test from 'node:test';
import assert from 'node:assert/strict';
import { consumeTableBlock, isTableSeparatorRow, splitTableRow } from './markdownTables';

test('splitTableRow handles escaped pipes and inline code pipes without splitting cells', () => {
  const row = '| `a | b` | Pattern \\| Regex | Note |';
  const cells = splitTableRow(row);
  assert.deepEqual(cells, ['`a | b`', 'Pattern | Regex', 'Note']);
});

test('consumeTableBlock parses standard piped GFM tables and alignments', () => {
  const lines = [
    '| Topic | Focus | Hours |',
    '| :--- | :---: | ---: |',
    '| Indexing | B-Trees & Hash | 4 |',
    '| Concurrency | MVCC & Locks | 6 |',
    '',
    'After table',
  ];

  const parsed = consumeTableBlock(lines, 0);
  assert.ok(parsed);
  assert.deepEqual(parsed.headers, ['Topic', 'Focus', 'Hours']);
  assert.deepEqual(parsed.alignments, ['left', 'center', 'right']);
  assert.deepEqual(parsed.rows, [
    ['Indexing', 'B-Trees & Hash', '4'],
    ['Concurrency', 'MVCC & Locks', '6'],
  ]);
  assert.equal(parsed.nextIndex, 4);
});

test('consumeTableBlock handles tables without outer pipes and uneven row columns', () => {
  const lines = [
    'Phase | Deliverable | Owner',
    '--- | --- | ---',
    'Week 1 | Clean Architecture',
    'Week 2 | Resilience | Team | Extra Detail',
  ];

  const parsed = consumeTableBlock(lines, 0);
  assert.ok(parsed);
  assert.deepEqual(parsed.headers, ['Phase', 'Deliverable', 'Owner']);
  assert.deepEqual(parsed.rows, [
    ['Week 1', 'Clean Architecture', ''],
    ['Week 2', 'Resilience', 'Team | Extra Detail'],
  ]);
});

test('consumeTableBlock keeps first body row when AI omits separator row', () => {
  const lines = [
    '| Metric | Value |',
    '| Latency | 25ms |',
    '| Throughput | 1200 rps |',
  ];

  assert.equal(isTableSeparatorRow(splitTableRow(lines[1])), false);
  const parsed = consumeTableBlock(lines, 0);
  assert.ok(parsed);
  assert.deepEqual(parsed.headers, ['Metric', 'Value']);
  assert.deepEqual(parsed.rows, [
    ['Latency', '25ms'],
    ['Throughput', '1200 rps'],
  ]);
});
