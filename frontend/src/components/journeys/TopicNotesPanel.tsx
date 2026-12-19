'use client';

import React, { useState } from 'react';
import { noteService } from '@/services/api/notes';
import { ApiError } from '@/services/api/errors';
import { Note } from '@/types/journey';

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
      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]/50 p-4 sm:p-5 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-[var(--text-main)]">
          Study Notes ({notes.length})
        </h3>
        <button
          type="button"
          onClick={() => setIsAdding((prev) => !prev)}
          className="text-xs font-semibold text-[var(--brand-text)] hover:underline cursor-pointer"
        >
          {isAdding ? 'Cancel' : '+ Add Note'}
        </button>
      </div>

      {notes.length === 0 && !isAdding ? (
        <p className="text-xs text-[var(--text-muted)]">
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
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs"
            >
              {editingNoteId === note.id ? (
                <div className="space-y-2">
                  <textarea
                    rows={3}
                    value={editingContent}
                    onChange={(e) => setEditingContent(e.target.value)}
                    className="w-full p-2.5 rounded-lg bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-main)] text-xs resize-none"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => void handleDelete(note.id)}
                      className="text-rose-600 dark:text-rose-400 hover:underline font-medium cursor-pointer"
                    >
                      Delete note
                    </button>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingNoteId(null);
                          setEditingContent('');
                        }}
                        className="px-2.5 py-1 rounded border border-[var(--border-subtle)] text-[var(--text-muted)] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isSaving || !editingContent.trim()}
                        onClick={() => void handleUpdate(note.id)}
                        className="px-3 py-1 rounded bg-[var(--brand-accent)] text-[var(--brand-on-accent)] font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex items-start justify-between gap-3">
                  <p className="text-[var(--text-main)] whitespace-pre-wrap leading-relaxed break-words flex-1">
                    {note.content}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingNoteId(note.id);
                      setEditingContent(note.content);
                    }}
                    className="text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] shrink-0 cursor-pointer"
                  >
                    Edit
                  </button>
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
            className="w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] resize-none"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isSaving || !draft.trim()}
              className="px-4 py-1.5 rounded-lg bg-[var(--brand-accent)] hover:bg-[var(--brand-hover)] text-[var(--brand-on-accent)] text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              {isSaving ? 'Saving...' : 'Save Note'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
