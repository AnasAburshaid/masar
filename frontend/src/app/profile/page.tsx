'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppLayout } from '@/components/layout/AppLayout';
import { useAuth } from '@/context/AuthContext';
import { documentService } from '@/services/api/documents';
import { ApiError } from '@/services/api/errors';
import { profileService } from '@/services/api/profile';
import { DocumentItem } from '@/types/document';
import {
  LearningProfile,
  ProfileCategory,
  ProfileItem,
  SkillLevel,
} from '@/types/profile';

const CATEGORIES: { label: string; value: ProfileCategory }[] = [
  { label: 'Skills', value: 'skill' },
  { label: 'Technologies', value: 'technology' },
  { label: 'Languages', value: 'language' },
  { label: 'Experience', value: 'experience' },
  { label: 'Projects', value: 'project' },
  { label: 'Knowledge', value: 'knowledge' },
  { label: 'Goals', value: 'goal' },
];

const SKILL_LEVELS: { label: string; value: SkillLevel }[] = [
  { label: 'Beginner', value: 'beginner' },
  { label: 'Intermediate', value: 'intermediate' },
  { label: 'Advanced', value: 'advanced' },
  { label: 'Expert', value: 'expert' },
];

function ProfileContent() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<LearningProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  // Bio state
  const [isEditingBio, setIsEditingBio] = useState(false);
  const [bioInput, setBioInput] = useState('');
  const [isSavingBio, setIsSavingBio] = useState(false);

  // Add / Edit Item Modal state
  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ProfileItem | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemCategory, setItemCategory] = useState<ProfileCategory>('skill');
  const [itemLevel, setItemLevel] = useState<SkillLevel | ''>('intermediate');
  const [itemDescription, setItemDescription] = useState('');
  const [itemDuration, setItemDuration] = useState('');
  const [itemTools, setItemTools] = useState<string[]>([]);
  const [customToolInput, setCustomToolInput] = useState('');
  const [isSavingItem, setIsSavingItem] = useState(false);

  // Extract from Document Modal state
  const [isExtractModalOpen, setIsExtractModalOpen] = useState(false);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<number | null>(null);
  const [isExtracting, setIsExtracting] = useState(false);
  const [isLoadingDocs, setIsLoadingDocs] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [extractionNotice, setExtractionNotice] = useState<{
    extractedCount: number;
    skippedDuplicates: string[];
    ignoredUnknown: string[];
  } | null>(null);

  const [actionInProgressId, setActionInProgressId] = useState<number | null>(null);

  const refreshProfile = useCallback(async () => {
    try {
      const data = await profileService.getProfile();
      setProfile(data);
      setBioInput(data.bio || '');
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.detail || err.message);
      } else if (err instanceof Error) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Failed to refresh profile.');
      }
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    profileService.getProfile().then(
      (data) => {
        if (isMounted) {
          setProfile(data);
          setBioInput(data.bio || '');
          setIsLoading(false);
        }
      },
      (err: unknown) => {
        if (isMounted) {
          if (err instanceof ApiError) {
            setErrorMsg(err.detail || err.message);
          } else if (err instanceof Error) {
            setErrorMsg(err.message);
          } else {
            setErrorMsg('Failed to load profile.');
          }
          setIsLoading(false);
        }
      }
    );

    return () => {
      isMounted = false;
    };
  }, []);

  const confirmedList = useMemo(() => profile?.confirmed_items || [], [profile]);
  const inferredList = useMemo(() => profile?.inferred_items || [], [profile]);

  // Existing skill/technology/language names to offer as one-click chips in project/experience forms
  const availableSkillSuggestions = useMemo(() => {
    const names = new Set<string>();
    for (const item of [...confirmedList, ...inferredList]) {
      if (['skill', 'technology', 'language', 'knowledge'].includes(item.category)) {
        names.add(item.name);
      }
    }
    return Array.from(names).sort();
  }, [confirmedList, inferredList]);

  const filteredConfirmed =
    selectedCategory === 'all'
      ? confirmedList
      : confirmedList.filter((item) => item.category === selectedCategory);

  const openAddModal = (defaultCat: ProfileCategory = 'skill') => {
    setModalError(null);
    setEditingItem(null);
    setItemName('');
    setItemCategory(defaultCat);
    setItemLevel('intermediate');
    setItemDescription('');
    setItemDuration('');
    setItemTools([]);
    setCustomToolInput('');
    setIsItemModalOpen(true);
  };

  const openEditModal = (item: ProfileItem) => {
    setModalError(null);
    setEditingItem(item);
    setItemName(item.name);
    setItemCategory(item.category);
    setItemLevel(item.level || '');
    setItemDescription(item.description || '');
    setItemDuration(item.duration || '');
    setItemTools(item.tools_used || []);
    setCustomToolInput('');
    setIsItemModalOpen(true);
  };

  const toggleToolSelection = (tool: string) => {
    setItemTools((prev) =>
      prev.some((t) => t.toLowerCase() === tool.toLowerCase())
        ? prev.filter((t) => t.toLowerCase() !== tool.toLowerCase())
        : [...prev, tool]
    );
  };

  const handleAddCustomTool = () => {
    const clean = customToolInput.trim();
    if (!clean) return;
    if (!itemTools.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      setItemTools((prev) => [...prev, clean]);
    }
    setCustomToolInput('');
  };

  const handleSaveBio = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsSavingBio(true);
      setErrorMsg(null);
      const updated = await profileService.updateBio(bioInput);
      setProfile(updated);
      setIsEditingBio(false);
      setSuccessMsg('Bio updated.');
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.detail || err.message);
      } else {
        setErrorMsg('Failed to update bio.');
      }
    } finally {
      setIsSavingBio(false);
    }
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName.trim()) return;

    const payload = {
      name: itemName.trim(),
      category: itemCategory,
      level: itemLevel ? itemLevel : null,
      description: itemDescription.trim() ? itemDescription.trim() : null,
      duration: itemDuration.trim() ? itemDuration.trim() : null,
      tools_used: itemTools,
    };

    try {
      setIsSavingItem(true);
      setErrorMsg(null);
      setModalError(null);

      if (editingItem) {
        await profileService.updateItem(editingItem.id, payload);
        setSuccessMsg(`Updated '${payload.name}'.`);
      } else {
        await profileService.addItem({ ...payload, is_confirmed: true });
        setSuccessMsg(`Added '${payload.name}' to your profile.`);
      }

      setIsItemModalOpen(false);
      setTimeout(() => setSuccessMsg(null), 3000);
      await refreshProfile();
    } catch (err) {
      if (err instanceof ApiError) {
        setModalError(err.detail || err.message);
      } else {
        setModalError('Failed to save profile item.');
      }
    } finally {
      setIsSavingItem(false);
    }
  };

  const handleConfirmItem = async (item: ProfileItem) => {
    try {
      setActionInProgressId(item.id);
      setErrorMsg(null);
      await profileService.confirmItem(item.id);
      setSuccessMsg(`Confirmed '${item.name}'.`);
      setTimeout(() => setSuccessMsg(null), 3000);
      await refreshProfile();
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.detail || err.message);
      } else {
        setErrorMsg('Failed to confirm item.');
      }
    } finally {
      setActionInProgressId(null);
    }
  };

  const handleDeleteItem = async (item: ProfileItem) => {
    if (!confirm(`Remove '${item.name}' from your profile?`)) return;

    try {
      setActionInProgressId(item.id);
      setErrorMsg(null);
      await profileService.deleteItem(item.id);
      setSuccessMsg(`Removed '${item.name}'.`);
      setTimeout(() => setSuccessMsg(null), 3000);
      await refreshProfile();
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.detail || err.message);
      } else {
        setErrorMsg('Failed to delete item.');
      }
    } finally {
      setActionInProgressId(null);
    }
  };

  const handleOpenExtractModal = async () => {
    setIsExtractModalOpen(true);
    try {
      setIsLoadingDocs(true);
      const docs = await documentService.listDocuments();
      setDocuments(docs);
      if (docs.length > 0) {
        setSelectedDocId(docs[0].id);
      }
    } catch {
      setErrorMsg('Failed to load documents for extraction.');
    } finally {
      setIsLoadingDocs(false);
    }
  };

  const handleExtractFromDocument = async () => {
    if (!selectedDocId) return;

    try {
      setIsExtracting(true);
      setErrorMsg(null);
      setExtractionNotice(null);
      const res = await profileService.extractFromDocument(selectedDocId);
      const skippedDuplicates = res.skipped_duplicates ?? [];
      const ignoredUnknown = res.ignored_unknown ?? [];

      setIsExtractModalOpen(false);

      if (skippedDuplicates.length > 0 || ignoredUnknown.length > 0) {
        setExtractionNotice({
          extractedCount: res.extracted_items.length,
          skippedDuplicates,
          ignoredUnknown,
        });
      } else {
        setSuccessMsg(
          `Extracted ${res.extracted_items.length} relevant item${res.extracted_items.length === 1 ? '' : 's'} awaiting your review.`
        );
        setTimeout(() => setSuccessMsg(null), 4000);
      }
      await refreshProfile();
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.detail || err.message);
      } else {
        setErrorMsg('Failed to extract skills from document.');
      }
    } finally {
      setIsExtracting(false);
    }
  };

  const isDetailedCategory =
    itemCategory === 'project' || itemCategory === 'experience';

  return (
    <div className="space-y-8">
          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-[var(--border-subtle)]">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-[var(--text-main)]">
                Knowledge Profile
              </h1>
              <p className="mt-1 text-sm text-[var(--text-muted)]">
                Your confirmed skills, projects, experience, and goals shared with AI Mentor.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleOpenExtractModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--text-main)] transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4 text-teal-600 dark:text-teal-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                </svg>
                <span>Extract from Document</span>
              </button>

              <button
                type="button"
                onClick={() => openAddModal('project')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--text-main)] transition-colors cursor-pointer"
              >
                <span>+ Add Project</span>
              </button>

              <button
                type="button"
                onClick={() => openAddModal('skill')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 transition-colors cursor-pointer"
              >
                <span>+ Add Skill / Goal</span>
              </button>
            </div>
          </div>

          {/* Alerts */}
          {errorMsg && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 text-xs flex items-center justify-between"
            >
              <span>{errorMsg}</span>
              <button type="button" onClick={() => setErrorMsg(null)} className="font-semibold ml-4 cursor-pointer">
                Dismiss
              </button>
            </div>
          )}

          {successMsg && (
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-xs flex items-center justify-between">
              <span>{successMsg}</span>
              <button type="button" onClick={() => setSuccessMsg(null)} className="font-semibold ml-4 cursor-pointer">
                Dismiss
              </button>
            </div>
          )}

          {extractionNotice && (
            <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs space-y-2">
              <div className="flex items-start justify-between gap-3">
                <p className="font-semibold text-[var(--text-main)]">
                  Document analysis complete: added {extractionNotice.extractedCount} new{' '}
                  {extractionNotice.extractedCount === 1 ? 'item' : 'items'} for review.
                </p>
                <button
                  type="button"
                  onClick={() => setExtractionNotice(null)}
                  className="text-[var(--text-muted)] hover:text-[var(--text-main)] font-semibold cursor-pointer shrink-0"
                >
                  Dismiss
                </button>
              </div>
              {extractionNotice.skippedDuplicates.length > 0 && (
                <p className="text-[var(--text-muted)]">
                  <span className="font-medium text-amber-600 dark:text-amber-400">
                    Duplicates skipped ({extractionNotice.skippedDuplicates.length}):
                  </span>{' '}
                  {extractionNotice.skippedDuplicates.join(', ')} — already in your profile and not copied again.
                </p>
              )}
              {extractionNotice.ignoredUnknown.length > 0 && (
                <p className="text-[var(--text-muted)]">
                  <span className="font-medium text-rose-600 dark:text-rose-400">
                    Ignored unrecognized entries ({extractionNotice.ignoredUnknown.length}):
                  </span>{' '}
                  {extractionNotice.ignoredUnknown.join(', ')} — skipped because these skill names do not appear to exist or are unrecognized.
                </p>
              )}
            </div>
          )}

          {/* Bio Card */}
          <div className="p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-teal-600/15 dark:bg-teal-500/20 flex items-center justify-center text-teal-700 dark:text-teal-300 font-semibold text-sm">
                  {user?.email?.charAt(0).toUpperCase() || 'U'}
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-main)]">
                    {user?.email || 'Learner Profile'}
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Background summary
                  </p>
                </div>
              </div>

              {!isEditingBio && (
                <button
                  type="button"
                  onClick={() => setIsEditingBio(true)}
                  className="text-xs font-medium text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                >
                  Edit bio
                </button>
              )}
            </div>

            {isEditingBio ? (
              <form onSubmit={handleSaveBio} className="space-y-3">
                <textarea
                  value={bioInput}
                  onChange={(e) => setBioInput(e.target.value)}
                  placeholder="e.g. Backend developer focusing on Python, distributed systems, and building production APIs."
                  rows={3}
                  maxLength={1000}
                  className="w-full text-sm p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditingBio(false);
                      setBioInput(profile?.bio || '');
                    }}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingBio}
                    className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50 cursor-pointer"
                  >
                    {isSavingBio ? 'Saving...' : 'Save bio'}
                  </button>
                </div>
              </form>
            ) : (
              <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                {profile?.bio
                  ? profile.bio
                  : 'No bio added yet. Add a brief summary of your background and goals so AI Mentor tailors plans to your experience.'}
              </p>
            )}
          </div>

          {/* Metrics Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
              <span className="text-xs font-medium text-[var(--text-muted)]">Total items</span>
              <p className="text-2xl font-bold tabular-nums text-[var(--text-main)] mt-1">
                {profile?.total_items || 0}
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
              <span className="text-xs font-medium text-[var(--text-muted)]">Confirmed</span>
              <p className="text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
                {confirmedList.length}
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
              <span className="text-xs font-medium text-[var(--text-muted)]">Pending review</span>
              <p className="text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400 mt-1">
                {inferredList.length}
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
              <span className="text-xs font-medium text-[var(--text-muted)]">Projects</span>
              <p className="text-2xl font-bold tabular-nums text-[var(--text-main)] mt-1">
                {confirmedList.filter((i) => i.category === 'project').length}
              </p>
            </div>
          </div>

          {/* Pending AI Review */}
          {inferredList.length > 0 && (
            <div className="p-5 rounded-2xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-800/50 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-amber-900 dark:text-amber-300">
                  Extracted Items Awaiting Review ({inferredList.length})
                </h3>
                <span className="text-xs text-amber-700 dark:text-amber-400">
                  Confirm items you want permanently saved to your profile.
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {inferredList.map((item) => (
                  <div
                    key={item.id}
                    className="p-4 rounded-xl bg-[var(--bg-surface)] border border-amber-200/80 dark:border-amber-900/50 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm text-[var(--text-main)]">
                          {item.name}
                        </span>
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-[var(--bg-subtle)] text-[var(--text-muted)] capitalize">
                          {item.category}
                        </span>
                      </div>

                      {item.duration && (
                        <p className="text-xs text-[var(--text-muted)]">
                          Duration: {item.duration}
                        </p>
                      )}

                      {item.description && (
                        <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                          {item.description}
                        </p>
                      )}

                      {item.tools_used && item.tools_used.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {item.tools_used.map((tool) => (
                            <span
                              key={tool}
                              className="px-2 py-0.5 rounded-md text-[11px] bg-[var(--bg-subtle)] text-[var(--text-main)]"
                            >
                              {tool}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        className="px-2.5 py-1 text-xs font-medium rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteItem(item)}
                        disabled={actionInProgressId === item.id}
                        className="px-2.5 py-1 text-xs font-medium rounded-lg text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                      >
                        Dismiss
                      </button>
                      <button
                        type="button"
                        onClick={() => handleConfirmItem(item)}
                        disabled={actionInProgressId === item.id}
                        className="px-3 py-1 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        Confirm
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Confirmed Knowledge & Projects */}
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-semibold text-[var(--text-main)]">
                  Confirmed Profile Items
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Used by AI Mentor to customize learning plans and recommendations.
                </p>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('all')}
                  className={`px-3 py-1 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                    selectedCategory === 'all'
                      ? 'bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950'
                      : 'bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                  }`}
                >
                  All ({confirmedList.length})
                </button>
                {CATEGORIES.map((cat) => {
                  const count = confirmedList.filter((i) => i.category === cat.value).length;
                  return (
                    <button
                      type="button"
                      key={cat.value}
                      onClick={() => setSelectedCategory(cat.value)}
                      className={`px-3 py-1 text-xs font-medium rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                        selectedCategory === cat.value
                          ? 'bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950'
                          : 'bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                      }`}
                    >
                      {cat.label} ({count})
                    </button>
                  );
                })}
              </div>
            </div>

            {isLoading ? (
              <div className="p-12 text-center text-xs text-[var(--text-muted)]">
                Loading your profile...
              </div>
            ) : filteredConfirmed.length === 0 ? (
              <div className="p-12 rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] text-center space-y-3">
                <p className="text-sm font-medium text-[var(--text-main)]">
                  No items in this category yet.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    openAddModal(
                      selectedCategory === 'all'
                        ? 'skill'
                        : (selectedCategory as ProfileCategory)
                    )
                  }
                  className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                >
                  + Add an item
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {filteredConfirmed.map((item) => (
                  <div
                    key={item.id}
                    className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-[var(--bg-subtle)] text-[var(--text-muted)] capitalize">
                          {item.category}
                        </span>
                        {item.level && (
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-teal-500/10 text-teal-700 dark:text-teal-300 capitalize">
                            {item.level}
                          </span>
                        )}
                      </div>

                      <h4 className="font-semibold text-[var(--text-main)] text-sm">
                        {item.name}
                      </h4>

                      {item.duration && (
                        <p className="text-xs text-[var(--text-muted)]">
                          Time spent: <span className="font-medium text-[var(--text-main)]">{item.duration}</span>
                        </p>
                      )}

                      {item.description && (
                        <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                          {item.description}
                        </p>
                      )}

                      {item.tools_used && item.tools_used.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {item.tools_used.map((tool) => (
                            <span
                              key={tool}
                              className="px-2 py-0.5 rounded-md text-[11px] bg-[var(--bg-subtle)] text-[var(--text-main)] border border-[var(--border-subtle)]"
                            >
                              {tool}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-2.5 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
                      <span className="capitalize">{item.source_type}</span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="hover:text-[var(--text-main)] font-medium cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteItem(item)}
                          disabled={actionInProgressId === item.id}
                          className="hover:text-rose-600 dark:hover:text-rose-400 font-medium cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Add / Edit Item Modal (with structured Project & Experience details) */}
          {isItemModalOpen && (
            <div
              className="fixed inset-0 z-[60] flex items-center justify-center bg-zinc-950/60 backdrop-blur-xs p-3 sm:p-4"
              onClick={(e) => {
                if (e.target === e.currentTarget) {
                  setIsItemModalOpen(false);
                  setModalError(null);
                }
              }}
            >
              <div className="w-full max-w-lg max-h-[86dvh] sm:max-h-[min(680px,calc(100dvh-2rem))] flex flex-col rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-2xl overflow-hidden">
                <div className="shrink-0 px-5 sm:px-6 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-[var(--text-main)]">
                      {editingItem
                        ? `Edit ${editingItem.category === 'project' ? 'Project' : editingItem.category === 'experience' ? 'Experience' : 'Profile Item'}`
                        : 'Add to Knowledge Profile'}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsItemModalOpen(false);
                      setModalError(null);
                    }}
                    title="Close"
                    aria-label="Close modal"
                    className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-subtle)] hover:bg-zinc-200 dark:hover:bg-zinc-700 text-[var(--text-main)] transition-colors cursor-pointer shrink-0"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>

                <form onSubmit={handleSaveItem} className="flex flex-col flex-1 min-h-0 overflow-hidden">
                  <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 py-4 space-y-3.5">
                    {modalError && (
                      <div
                        role="alert"
                        className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 text-xs"
                      >
                        {modalError}
                      </div>
                    )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                        Category *
                      </label>
                      <select
                        value={itemCategory}
                        onChange={(e) => setItemCategory(e.target.value as ProfileCategory)}
                        className="w-full text-sm p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600"
                      >
                        {CATEGORIES.map((cat) => (
                          <option key={cat.value} value={cat.value}>
                            {cat.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                        Level (Optional)
                      </label>
                      <select
                        value={itemLevel}
                        onChange={(e) => setItemLevel(e.target.value as SkillLevel | '')}
                        className="w-full text-sm p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600"
                      >
                        <option value="">Not applicable</option>
                        {SKILL_LEVELS.map((lvl) => (
                          <option key={lvl.value} value={lvl.value}>
                            {lvl.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                      {itemCategory === 'project'
                        ? 'Project Title *'
                        : itemCategory === 'experience'
                          ? 'Role / Experience Title *'
                          : 'Name *'}
                    </label>
                    <input
                      type="text"
                      required
                      value={itemName}
                      onChange={(e) => setItemName(e.target.value)}
                      placeholder={
                        itemCategory === 'project'
                          ? 'e.g. Distributed Task Queue Engine'
                          : itemCategory === 'experience'
                            ? 'e.g. Backend Engineering Intern at Acme'
                            : 'e.g. Python, Docker, Next.js, System Design'
                      }
                      className="w-full text-sm p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600"
                    />
                  </div>

                  {/* Structured Time Spent & Description (Highlighted for Projects & Experience, available for all) */}
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                      {isDetailedCategory
                        ? 'Time Spent / Duration'
                        : 'Timeframe / Duration (Optional)'}
                    </label>
                    <input
                      type="text"
                      value={itemDuration}
                      onChange={(e) => setItemDuration(e.target.value)}
                      placeholder="e.g. 3 weeks, 45 hours, 6 months"
                      className="w-full text-sm p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                      Description {isDetailedCategory ? '' : '(Optional)'}
                    </label>
                    <textarea
                      rows={2}
                      maxLength={1000}
                      value={itemDescription}
                      onChange={(e) => setItemDescription(e.target.value)}
                      placeholder={
                        itemCategory === 'project'
                          ? 'What did you build, what challenges did you solve, and what was the outcome?'
                          : 'Add brief context or scope details...'
                      }
                      className="w-full text-sm p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600"
                    />
                  </div>

                  {/* Tools & Skills Used Picker */}
                  {isDetailedCategory && (
                    <div className="space-y-2.5 p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]">
                      <label className="block text-xs font-medium text-[var(--text-main)]">
                        Tools &amp; Skills Used
                      </label>

                      {availableSkillSuggestions.length > 0 && (
                        <div className="space-y-1">
                          <span className="text-[11px] text-[var(--text-muted)] block">
                            Select from your profile:
                          </span>
                          <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pr-1">
                            {availableSkillSuggestions.map((skillName) => {
                              const selected = itemTools.some(
                                (t) => t.toLowerCase() === skillName.toLowerCase()
                              );
                              return (
                                <button
                                  key={skillName}
                                  type="button"
                                  onClick={() => toggleToolSelection(skillName)}
                                  className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                                    selected
                                      ? 'bg-teal-600 border-teal-600 text-white dark:bg-teal-500 dark:border-teal-500 dark:text-slate-950'
                                      : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                                  }`}
                                >
                                  {selected ? `${skillName} (Selected)` : `+ ${skillName}`}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="text"
                          value={customToolInput}
                          onChange={(e) => setCustomToolInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddCustomTool();
                            }
                          }}
                          placeholder="Add tool (e.g. Redis, Docker)"
                          className="flex-1 text-xs p-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-emerald-600"
                        />
                        <button
                          type="button"
                          onClick={handleAddCustomTool}
                          className="px-3 py-2 text-xs font-medium rounded-lg bg-[var(--bg-subtle)] hover:bg-[var(--border-subtle)] text-[var(--text-main)] cursor-pointer"
                        >
                          Add tool
                        </button>
                      </div>

                      {itemTools.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {itemTools.map((tool) => (
                            <span
                              key={tool}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            >
                              {tool}
                              <button
                                type="button"
                                onClick={() => toggleToolSelection(tool)}
                                aria-label={`Remove ${tool}`}
                                className="hover:opacity-75 cursor-pointer"
                              >
                                ×
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                      </div>
                  )}
                  </div>

                  <div className="shrink-0 px-6 py-4 border-t border-[var(--border-subtle)] bg-[var(--bg-page)] flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIsItemModalOpen(false);
                        setModalError(null);
                      }}
                      className="px-3.5 py-2 text-xs font-medium rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSavingItem || !itemName.trim()}
                      className="px-4 py-2 text-xs font-semibold rounded-xl bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 disabled:opacity-50 cursor-pointer"
                    >
                      {isSavingItem
                        ? 'Saving...'
                        : editingItem
                          ? 'Save changes'
                          : 'Add to profile'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Extract From Document Modal */}
          {isExtractModalOpen && (
            <div
              className="fixed inset-0 z-[60] flex items-center justify-center bg-zinc-950/60 backdrop-blur-xs p-3 sm:p-4"
              onClick={(e) => {
                if (e.target === e.currentTarget) {
                  setIsExtractModalOpen(false);
                }
              }}
            >
              <div className="w-full max-w-md max-h-[86dvh] flex flex-col rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-2xl overflow-hidden">
                <div className="shrink-0 px-5 sm:px-6 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-3">
                  <h3 className="text-base font-semibold text-[var(--text-main)]">
                    Extract from Document
                  </h3>
                  <button
                    type="button"
                    onClick={() => setIsExtractModalOpen(false)}
                    title="Close"
                    aria-label="Close modal"
                    className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-subtle)] hover:bg-zinc-200 dark:hover:bg-zinc-700 text-[var(--text-main)] transition-colors cursor-pointer shrink-0"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-4">
                  <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                    Select an uploaded CV, project doc, or syllabus. Masar will extract verified technical skills and structured projects (skipping duplicates and ignoring unfamiliar terms) for your approval.
                  </p>

                  {isLoadingDocs ? (
                    <div className="py-6 text-center text-xs text-[var(--text-muted)]">
                      Loading documents...
                    </div>
                  ) : documents.length === 0 ? (
                    <div className="py-6 text-center text-xs text-[var(--text-muted)] space-y-1.5">
                      <p>No documents uploaded yet.</p>
                      <p>Upload a document in AI Mentor first.</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <label className="block text-xs font-medium text-[var(--text-main)]">
                        Select Document
                      </label>
                      <select
                        value={selectedDocId || ''}
                        onChange={(e) => setSelectedDocId(Number(e.target.value))}
                        className="w-full text-sm p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600"
                      >
                        {documents.map((doc) => (
                          <option key={doc.id} value={doc.id}>
                            {doc.filename} ({doc.file_type})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div className="shrink-0 px-6 py-4 border-t border-[var(--border-subtle)] bg-[var(--bg-page)] flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsExtractModalOpen(false)}
                    className="px-3.5 py-2 text-xs font-medium rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  {documents.length > 0 && !isLoadingDocs && (
                    <button
                      type="button"
                      onClick={handleExtractFromDocument}
                      disabled={isExtracting || !selectedDocId}
                      className="px-4 py-2 text-xs font-semibold rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50 cursor-pointer"
                    >
                      {isExtracting ? 'Analyzing...' : 'Extract profile items'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
  );
}

export default function ProfilePage() {
  return (
    <ProtectedRoute>
      <AppLayout>
        <ProfileContent />
      </AppLayout>
    </ProtectedRoute>
  );
}
