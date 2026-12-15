import { ActionProposal } from '@/types/action';
import { ConversationMessage } from '@/types/conversation';

export type ChatTimelineItem =
  | { kind: 'message'; key: string; message: ConversationMessage }
  | { kind: 'proposal'; key: string; proposal: ActionProposal };

function parseTimestampMs(raw: string): number {
  const parsed = Date.parse(raw);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function deduplicateMessages(messages: ConversationMessage[]): ConversationMessage[] {
  const byId = new Map<number, ConversationMessage>();
  for (const msg of messages) {
    byId.set(msg.id, msg);
  }
  return Array.from(byId.values()).sort((a, b) => {
    const diff = parseTimestampMs(a.created_at) - parseTimestampMs(b.created_at);
    if (diff !== 0) return diff;
    // Keep optimistic negative temporary user message after committed history
    if (a.id < 0 && b.id >= 0) return 1;
    if (b.id < 0 && a.id >= 0) return -1;
    return a.id - b.id;
  });
}

function deduplicateProposals(proposals: ActionProposal[]): ActionProposal[] {
  const byId = new Map<number, ActionProposal>();
  for (const prop of proposals) {
    byId.set(prop.id, prop);
  }
  return Array.from(byId.values()).sort((a, b) => {
    const diff = parseTimestampMs(a.created_at) - parseTimestampMs(b.created_at);
    if (diff !== 0) return diff;
    return a.id - b.id;
  });
}

/**
 * Interleave messages and action proposals in chronological conversation order.
 *
 * Ensures each ActionProposal stays anchored directly after the assistant response
 * that generated it—even for legacy records where proposal.created_at was recorded
 * milliseconds before assistant_message.created_at—so subsequent user prompts and
 * replies always appear chronologically below resolved proposals.
 */
export function buildChatTimeline(
  messages: ConversationMessage[],
  proposals: ActionProposal[]
): ChatTimelineItem[] {
  const sortedMessages = deduplicateMessages(messages);
  const sortedProposals = deduplicateProposals(proposals);

  // Slot `-1` means before message 0; slot `i` means immediately after sortedMessages[i].
  const proposalsBySlot = new Map<number, ActionProposal[]>();
  const pushToSlot = (slot: number, proposal: ActionProposal) => {
    const existing = proposalsBySlot.get(slot);
    if (existing) {
      existing.push(proposal);
    } else {
      proposalsBySlot.set(slot, [proposal]);
    }
  };

  for (const proposal of sortedProposals) {
    const pTs = parseTimestampMs(proposal.created_at);

    // 1. Check if there is an assistant message up to 5s AFTER proposal (legacy turn ordering)
    //    with no user message created in between.
    let anchorIndex: number | null = null;
    for (let i = 0; i < sortedMessages.length; i++) {
      const msg = sortedMessages[i];
      const mTs = parseTimestampMs(msg.created_at);
      if (mTs < pTs) {
        continue;
      }
      if (msg.role === 'user') {
        break;
      }
      if (msg.role === 'assistant' && mTs - pTs <= 5000) {
        anchorIndex = i;
        break;
      }
    }

    // 2. Otherwise place strictly after the latest message created at or before proposal.created_at.
    if (anchorIndex === null) {
      let latestBefore = -1;
      for (let i = 0; i < sortedMessages.length; i++) {
        const mTs = parseTimestampMs(sortedMessages[i].created_at);
        if (mTs <= pTs) {
          latestBefore = i;
        } else {
          break;
        }
      }
      anchorIndex = latestBefore;
    }

    pushToSlot(anchorIndex, proposal);
  }

  const timeline: ChatTimelineItem[] = [];

  const beforeZero = proposalsBySlot.get(-1);
  if (beforeZero) {
    for (const proposal of beforeZero) {
      timeline.push({
        kind: 'proposal',
        key: `proposal-${proposal.id}`,
        proposal,
      });
    }
  }

  for (let i = 0; i < sortedMessages.length; i++) {
    const msg = sortedMessages[i];
    timeline.push({
      kind: 'message',
      key: `msg-${msg.id}`,
      message: msg,
    });

    const attachedProposals = proposalsBySlot.get(i);
    if (attachedProposals) {
      for (const proposal of attachedProposals) {
        timeline.push({
          kind: 'proposal',
          key: `proposal-${proposal.id}`,
          proposal,
        });
      }
    }
  }

  return timeline;
}
