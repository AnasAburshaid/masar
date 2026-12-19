'use client';

import React, { useState } from 'react';
import { FileText, Pencil, Plus, Trash2 } from 'lucide-react';
import { noteService } from '@/services/api/notes';
import { ApiError } from '@/services/api/errors';
import { Note } from '@/types/journey';
import { Button } from '@/components/ui';

interface TopicNotesPanelProps {
  topicId: number;
  notes: Note[];
  onChanged: () => Promise<void>;
  onError: (msg: string) => void;
}

export function TopicNotesPanel({
  topicId,
  notes,
  onChanged,
  onError,
}: TopicNotesPanelProps) {
  const [isAdding, setIsAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<number | null>(null);
  const [editingContent, setEditingContent] = useState('');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned) return;
    setIsSaving(true);
    try {
      await noteService.createNote({ topic_id: topicId, content: cleaned });
      setDraft('');
      setIsAdding(false);
      await onChanged();
    } catch (err: unknown) {
      onError(err instanceof ApiError ? err.userMessage : 'Failed to save note.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdate = async (noteId: number) => {
    const cleaned = editingContent.trim();
    if (!cleaned) return;
    setIsSaving(true);
    try {
      await noteService.updateNote(noteId, { content: cleaned });
      setEditingNoteId(null);
      setEditingContent('');
      await onChanged();
    } catch (err: unknown) {
      onError(err instanceof ApiError ? err.userMessage : 'Failed to update note.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (noteId: number) => {
    setIsSaving(true);
    try {
      await noteService.deleteNote(noteId);
      if (editingNoteId === noteId) {
        setEditingNoteId(null);
        setEditingContent('');
      }
      await onChanged();
    } catch (err: unknown) {
      onError(err instanceof ApiError ? err.userMessage : 'Failed to delete note.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section
      aria-label="Study notes"
      className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/35 p-4 sm:p-5 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[14px] font-semibold text-[var(--text-main)] flex items-center gap-2">
          <FileText className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.75} aria-hidden="true" />
          <span>Study Notes ({notes.length})</span>
        </h3>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setIsAdding((prev) => !prev)}
        >
          {!isAdding && <Plus className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />}
          <span>{isAdding ? 'Cancel' : 'Add Note'}</span>
        </Button>
      </div>

      {notes.length === 0 && !isAdding ? (
        <p className="text-[13px] text-[var(--text-muted)]">
          No notes saved yet. Capture commands, architecture decisions, or key takeaways here.
        </p>
      ) : (
        <div className="space-y-2">
          {notes.map((note) => (
            <div
              key={note.id}
              onDoubleClick={() => {
                setEditingNoteId(note.id);
                setEditingContent(note.content);
              }}
              title="Double-click to edit note"
              className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-[13px]"
            >
              {editingNoteId === note.id ? (
                <div className="space-y-2">
                  <textarea
                    rows={3}
                    value={editingContent}
                    onChange={(e) => setEditingContent(e.target.value)}
                    className="w-full p-2.5 rounded-[var(--radius-sm)] bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] text-[13px] resize-none focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]/25"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={isSaving}
                      onClick={() => void handleDelete(note.id)}
                      className="text-[var(--status-danger-text)]"
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>Delete note</span>
                    </Button>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setEditingNoteId(null);
                          setEditingContent('');
                        }}
                      >
                        Cancel
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={isSaving || !editingContent.trim()}
                        onClick={() => void handleUpdate(note.id)}
                      >
                        Save
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex items-start justify-between gap-3">
                  <p className="text-[var(--text-main)] whitespace-pre-wrap leading-relaxed break-words flex-1">
                    {note.content}
                  </p>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setEditingNoteId(note.id);
                      setEditingContent(note.content);
                    }}
                    className="shrink-0"
                  >
                    <Pencil className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                    <span>Edit</span>
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {isAdding && (
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-2 pt-1">
          <textarea
            rows={3}
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Write a study note, code snippet, or exercise reminder..."
            className="w-full px-3 py-2 rounded-[var(--radius-md)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[13px] text-[var(--text-main)] resize-none focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]/25"
          />
          <div className="flex justify-end">
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={isSaving || !draft.trim()}
            >
              {isSaving ? 'Saving...' : 'Save Note'}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
