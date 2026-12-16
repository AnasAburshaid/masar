/**
 * Pure helper utilities for validating, formatting, and reordering roadmap edits.
 */

export function parseLinesToList(raw: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const cleaned = line.trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(cleaned);
    }
  }
  return result;
}

export function parseCommaList(raw: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(',')) {
    const cleaned = part.trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(cleaned);
    }
  }
  return result;
}

/**
 * Compute updated sequential (1-based) order assignments after moving an item up or down.
 * Returns only entries whose `order` value actually changed to minimize API calls.
 */
export function computeReorderUpdates<T extends { id: number; order?: number }>(
  items: T[],
  index: number,
  direction: 'up' | 'down'
): Array<{ id: number; order: number }> {
  const targetIndex = direction === 'up' ? index - 1 : index + 1;
  if (index < 0 || index >= items.length || targetIndex < 0 || targetIndex >= items.length) {
    return [];
  }

  const reordered = [...items];
  const [moved] = reordered.splice(index, 1);
  reordered.splice(targetIndex, 0, moved);

  const updates: Array<{ id: number; order: number }> = [];
  reordered.forEach((entry, idx) => {
    const nextOrder = idx + 1;
    if ((entry.order ?? 0) !== nextOrder) {
      updates.push({ id: entry.id, order: nextOrder });
    }
  });
  return updates;
}

/**
 * Build an explicit confirmation message when deleting items that hold completed progress.
 */
export function getDestructiveConfirmMessage(
  itemLabel: string,
  title: string,
  completedCount: number,
  unitLabel = 'completed items'
): string {
  if (completedCount > 0) {
    return `Delete ${itemLabel} "${title}"? It currently includes ${completedCount} ${unitLabel}; deleting it will permanently remove associated notes/checklists and recalculate overall progress.`;
  }
  return `Delete ${itemLabel} "${title}" and its attached contents?`;
}
