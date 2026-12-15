import test from 'node:test';
import assert from 'node:assert/strict';
import { buildChatTimeline } from './chatTimeline';
import { ActionProposal } from '@/types/action';
import { ConversationMessage } from '@/types/conversation';

const makeMsg = (
  id: number,
  role: 'user' | 'assistant',
  content: string,
  created_at: string
): ConversationMessage => ({
  id,
  conversation_id: 1,
  role,
  content,
  created_at,
});

const makeProposal = (
  id: number,
  status: ActionProposal['status'],
  created_at: string
): ActionProposal => ({
  id,
  conversation_id: 1,
  user_id: 1,
  title: `Proposal ${id}`,
  status,
  has_destructive_actions: false,
  actions: [],
  results: [],
  created_at,
});

test('follow-up prompts and replies appear below older resolved proposals in chronological order', () => {
  const messages = [
    makeMsg(1, 'user', 'Build my .NET roadmap', '2026-12-14T01:00:00Z'),
    makeMsg(2, 'assistant', 'Here is your .NET sprint plan.', '2026-12-14T01:00:10Z'),
    makeMsg(3, 'user', 'Now explain Week 1', '2026-12-14T01:01:00Z'),
    makeMsg(4, 'assistant', 'Week 1 covers Clean Architecture.', '2026-12-14T01:01:08Z'),
  ];
  const proposals = [makeProposal(10, 'executed', '2026-12-14T01:00:11Z')];

  const timeline = buildChatTimeline(messages, proposals);
  assert.deepEqual(
    timeline.map((item) =>
      item.kind === 'message' ? `msg:${item.message.id}` : `prop:${item.proposal.id}`
    ),
    ['msg:1', 'msg:2', 'prop:10', 'msg:3', 'msg:4']
  );
});

test('legacy proposal created milliseconds before companion assistant reply stays anchored after it', () => {
  const messages = [
    makeMsg(1, 'user', 'Create Go plan', '2026-12-14T01:00:00.000Z'),
    makeMsg(2, 'assistant', 'Review this plan.', '2026-12-14T01:00:05.050Z'),
    makeMsg(3, 'user', 'Make it shorter', '2026-12-14T01:02:00.000Z'),
    makeMsg(4, 'assistant', 'Updated shorter plan.', '2026-12-14T01:02:06.050Z'),
  ];
  const proposals = [
    makeProposal(10, 'rejected', '2026-12-14T01:00:05.000Z'),
    makeProposal(11, 'pending', '2026-12-14T01:02:06.000Z'),
  ];

  const timeline = buildChatTimeline(messages, proposals);
  assert.deepEqual(
    timeline.map((item) =>
      item.kind === 'message' ? `msg:${item.message.id}` : `prop:${item.proposal.id}`
    ),
    ['msg:1', 'msg:2', 'prop:10', 'msg:3', 'msg:4', 'prop:11']
  );
});
