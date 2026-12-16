'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppLayout } from '@/components/layout/AppLayout';
import { ProfileActivityPanel } from '@/components/profile/ProfileActivityPanel';
import { ProfileDeleteConfirmModal } from '@/components/profile/ProfileDeleteConfirmModal';
import { ProfileDocumentDeleteModal } from '@/components/profile/ProfileDocumentDeleteModal';
import { ProfileDocumentDetailModal } from '@/components/profile/ProfileDocumentDetailModal';
import { ProfileDocumentsPanel } from '@/components/profile/ProfileDocumentsPanel';
import { ProfileExtractModal } from '@/components/profile/ProfileExtractModal';
import { ProfileHubNav } from '@/components/profile/ProfileHubNav';
import { ProfileItemDetailModal } from '@/components/profile/ProfileItemDetailModal';
import {
  ProfileItemModal,
  type ProfileItemFormValues,
} from '@/components/profile/ProfileItemModal';
import { ProfileOverviewPanel } from '@/components/profile/ProfileOverviewPanel';
import { ProfileReviewBanner } from '@/components/profile/ProfileReviewBanner';
import { ProfileSectionList } from '@/components/profile/ProfileSectionList';
import { useAuth } from '@/context/AuthContext';
import { parseLinesToList } from '@/lib/journeyEditHelpers';
import {
  computeProfileCompleteness,
  getItemsForHubSection,
  getVisibleHubSections,
  SECTION_BY_CATEGORY,
  type ProfileHubSectionId,
} from '@/lib/profileHubHelpers';
import { documentService } from '@/services/api/documents';
import { ApiError } from '@/services/api/errors';
import { profileService } from '@/services/api/profile';
import type { DocumentItem } from '@/types/document';
import type {
  LearningProfile,
  ProfileCategory,
  ProfileExtractionConflict,
  ProfileIntelligenceResponse,
  ProfileItem,
} from '@/types/profile';

function ProfileContent() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<LearningProfile | null>(null);
  const [intelligence, setIntelligence] = useState<ProfileIntelligenceResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [activeSection, setActiveSection] = useState<ProfileHubSectionId>('overview');
  const [isReviewExpanded, setIsReviewExpanded] = useState(false);

  // Bio state
  const [isEditingBio, setIsEditingBio] = useState(false);
  const [bioInput, setBioInput] = useState('');
  const [isSavingBio, setIsSavingBio] = useState(false);

  // Inspect / Delete Confirmation state
  const [inspectingItem, setInspectingItem] = useState<ProfileItem | null>(null);
  const [pendingDeleteItem, setPendingDeleteItem] = useState<ProfileItem | null>(null);

  // Add / Edit Item Modal state
  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [modalSeedCount, setModalSeedCount] = useState(0);
  const [editingItem, setEditingItem] = useState<ProfileItem | null>(null);
  const [modalInitialValues, setModalInitialValues] = useState<ProfileItemFormValues>({
    name: '',
    category: 'skill',
    level: 'intermediate',
    description: '',
    duration: '',
    tools_used: [],
    organization: '',
    role: '',
    start_date: '',
    end_date: '',
    is_current: false,
    highlights_text: '',
    status: '',
  });
  const [isSavingItem, setIsSavingItem] = useState(false);

  // Extract & Document Library state
  const [isExtractModalOpen, setIsExtractModalOpen] = useState(false);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<number | null>(null);
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractingDocId, setExtractingDocId] = useState<number | null>(null);
  const [isUploadingDoc, setIsUploadingDoc] = useState(false);
  const [isLoadingDocs, setIsLoadingDocs] = useState(true);
  const [inspectingDocument, setInspectingDocument] = useState<DocumentItem | null>(null);
  const [pendingDeleteDocument, setPendingDeleteDocument] = useState<DocumentItem | null>(null);
  const [isDeletingDocument, setIsDeletingDocument] = useState(false);
  const [sourceDocFilterId, setSourceDocFilterId] = useState<number | null>(null);
  const [isBatchConfirming, setIsBatchConfirming] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [extractionNotice, setExtractionNotice] = useState<{
    filename?: string;
    extractedCount: number;
    skippedDuplicates: string[];
    ignoredUnknown: string[];
    potentialConflicts: ProfileExtractionConflict[];
  } | null>(null);

  const [actionInProgressId, setActionInProgressId] = useState<number | null>(null);

  const refreshDocuments = useCallback(async () => {
    try {
      const docs = await documentService.listDocuments();
      setDocuments(docs);
      setSelectedDocId((prev) => prev ?? (docs[0]?.id ?? null));
      setInspectingDocument((prev) =>
        prev ? docs.find((d) => d.id === prev.id) || prev : null
      );
    } catch {
      // Non-fatal if background doc refresh fails
    } finally {
      setIsLoadingDocs(false);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    try {
      const [data, intel] = await Promise.all([
        profileService.getProfile(),
        profileService.getIntelligence().catch(() => null),
      ]);
      setProfile(data);
      setBioInput(data.bio || '');
      if (intel) {
        setIntelligence(intel);
      }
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

    Promise.allSettled([
      profileService.getProfile(),
      documentService.listDocuments(),
      profileService.getIntelligence(),
    ]).then(([profileResult, docsResult, intelResult]) => {
      if (!isMounted) return;
      if (profileResult.status === 'fulfilled') {
        setProfile(profileResult.value);
        setBioInput(profileResult.value.bio || '');
      } else {
        const err = profileResult.reason;
        if (err instanceof ApiError) {
          setErrorMsg(err.detail || err.message);
        } else if (err instanceof Error) {
          setErrorMsg(err.message);
        } else {
          setErrorMsg('Failed to load profile.');
        }
      }

      if (docsResult.status === 'fulfilled') {
        setDocuments(docsResult.value);
        if (docsResult.value.length > 0) {
          setSelectedDocId(docsResult.value[0].id);
        }
      }

      if (intelResult.status === 'fulfilled') {
        setIntelligence(intelResult.value);
      }

      setIsLoading(false);
      setIsLoadingDocs(false);
    });

    return () => {
      isMounted = false;
    };
  }, []);

  const confirmedList = useMemo(() => profile?.confirmed_items || [], [profile]);
  const inferredList = useMemo(() => profile?.inferred_items || [], [profile]);

  const documentsById = useMemo(() => {
    const map: Record<number, DocumentItem> = {};
    for (const doc of documents) {
      map[doc.id] = doc;
    }
    return map;
  }, [documents]);

  const visibleSections = useMemo(
    () =>
      getVisibleHubSections(
        confirmedList,
        activeSection,
        documents.length,
        intelligence?.suggestions.length ?? 0
      ),
    [confirmedList, activeSection, documents.length, intelligence]
  );

  const activeSectionDef = useMemo(
    () =>
      visibleSections.find((s) => s.id === activeSection) ||
      visibleSections[0],
    [visibleSections, activeSection]
  );

  const sectionItems = useMemo(
    () => getItemsForHubSection(confirmedList, activeSection),
    [confirmedList, activeSection]
  );

  const completeness = useMemo(
    () => computeProfileCompleteness(profile),
    [profile]
  );

  const availableSkillSuggestions = useMemo(() => {
    const names = new Set<string>();
    for (const item of [...confirmedList, ...inferredList]) {
      if (['skill', 'technology', 'language', 'knowledge'].includes(item.category)) {
        names.add(item.name);
      }
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [confirmedList, inferredList]);

  const openAddModal = (defaultCat: ProfileCategory = 'skill') => {
    setInspectingItem(null);
    setEditingItem(null);
    const isSkillDefault = ['skill', 'technology', 'language', 'knowledge'].includes(defaultCat);
    setModalInitialValues({
      name: '',
      category: defaultCat,
      level: isSkillDefault ? 'intermediate' : '',
      description: '',
      duration: '',
      tools_used: [],
      organization: '',
      role: '',
      start_date: '',
      end_date: '',
      is_current: false,
      highlights_text: '',
      status: defaultCat === 'goal' ? 'active' : '',
    });
    setModalSeedCount((c) => c + 1);
    setModalError(null);
    setIsItemModalOpen(true);
  };

  const openEditModal = (item: ProfileItem) => {
    setInspectingItem(null);
    setEditingItem(item);
    setModalInitialValues({
      name: item.name,
      category: item.category,
      level: item.level || '',
      description: item.description || '',
      duration: item.duration || '',
      tools_used: item.tools_used || [],
      organization: item.organization || '',
      role: item.role || '',
      start_date: item.start_date || '',
      end_date: item.end_date || '',
      is_current: Boolean(item.is_current),
      highlights_text: (item.highlights || []).join('\n'),
      status: item.status || '',
    });
    setModalSeedCount((c) => c + 1);
    setModalError(null);
    setIsItemModalOpen(true);
  };

  const handleSaveBio = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingBio(true);
    setErrorMsg(null);
    try {
      const updated = await profileService.updateBio(bioInput);
      setProfile(updated);
      setIsEditingBio(false);
      setSuccessMsg('Professional summary updated.');
      const intel = await profileService.getIntelligence().catch(() => null);
      if (intel) setIntelligence(intel);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.detail || err.message : 'Failed to update bio.');
    } finally {
      setIsSavingBio(false);
    }
  };

  const handleSaveItem = async (values: ProfileItemFormValues) => {
    if (!values.name.trim()) return;
    setIsSavingItem(true);
    setModalError(null);
    setErrorMsg(null);
    const showsTools = ['project', 'experience', 'education'].includes(values.category);
    const highlightsList = parseLinesToList(values.highlights_text);

    try {
      if (editingItem) {
        // Send empty string for optional text fields when cleared so backend normalizes them to None.
        await profileService.updateItem(editingItem.id, {
          name: values.name.trim(),
          category: values.category,
          level: (values.level || '') as unknown as null,
          description: values.description.trim(),
          duration: values.duration.trim(),
          tools_used: showsTools ? values.tools_used : [],
          organization: values.organization.trim(),
          role: values.role.trim(),
          start_date: values.start_date.trim(),
          end_date: values.end_date.trim(),
          is_current: values.is_current,
          highlights: highlightsList,
          status: (values.status || '') as unknown as null,
        });
        setSuccessMsg(`Updated '${values.name.trim()}'.`);
      } else {
        await profileService.addItem({
          name: values.name.trim(),
          category: values.category,
          level: values.level || null,
          description: values.description.trim() || null,
          duration: values.duration.trim() || null,
          tools_used: showsTools ? values.tools_used : [],
          organization: values.organization.trim() || null,
          role: values.role.trim() || null,
          start_date: values.start_date.trim() || null,
          end_date: values.end_date.trim() || null,
          is_current: values.is_current,
          highlights: highlightsList,
          status: values.status || null,
          is_confirmed: true,
        });
        setSuccessMsg(`Added '${values.name.trim()}' to your profile.`);
        if (activeSection !== 'overview') {
          setActiveSection(SECTION_BY_CATEGORY[values.category]);
        }
      }
      setIsItemModalOpen(false);
      await refreshProfile();
    } catch (err) {
      setModalError(
        err instanceof ApiError
          ? err.detail || err.message
          : 'Failed to save profile item.'
      );
    } finally {
      setIsSavingItem(false);
    }
  };

  const handleConfirmItem = async (item: ProfileItem) => {
    setActionInProgressId(item.id);
    setErrorMsg(null);
    try {
      await profileService.confirmItem(item.id);
      setSuccessMsg(`Confirmed '${item.name}'.`);
      await refreshProfile();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.detail || err.message : 'Failed to confirm item.');
    } finally {
      setActionInProgressId(null);
    }
  };

  const executeDeleteItem = async (item: ProfileItem) => {
    setActionInProgressId(item.id);
    setErrorMsg(null);
    try {
      await profileService.deleteItem(item.id);
      setPendingDeleteItem(null);
      setInspectingItem(null);
      setSuccessMsg(`Removed '${item.name}'.`);
      await refreshProfile();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.detail || err.message : 'Failed to remove item.');
    } finally {
      setActionInProgressId(null);
    }
  };

  const runExtractionForDocument = async (docId: number, filename?: string) => {
    setExtractingDocId(docId);
    setIsExtracting(true);
    setErrorMsg(null);
    try {
      const res = await profileService.extractFromDocument(docId);
      setIsExtractModalOpen(false);
      setExtractionNotice({
        filename: filename || documentsById[docId]?.filename,
        extractedCount: res.extracted_items.length,
        skippedDuplicates: res.skipped_duplicates || [],
        ignoredUnknown: res.ignored_unknown || [],
        potentialConflicts: res.potential_conflicts || [],
      });
      setSourceDocFilterId(null);
      setIsReviewExpanded(true);
      setSuccessMsg(
        `Extracted ${res.extracted_items.length} new profile ${
          res.extracted_items.length === 1 ? 'item' : 'items'
        } awaiting confirmation.`
      );
      await Promise.all([refreshProfile(), refreshDocuments()]);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.detail || err.message : 'Extraction failed.');
      await refreshDocuments();
    } finally {
      setIsExtracting(false);
      setExtractingDocId(null);
    }
  };

  const validateUploadFile = (file: File): string | null => {
    const lowerName = file.name.toLowerCase();
    const validExt = ['.pdf', '.txt', '.text', '.md', '.markdown'].some((ext) =>
      lowerName.endsWith(ext)
    );
    if (!validExt) {
      return `Unsupported file type for '${file.name}'. Allowed formats: PDF (.pdf), Text (.txt), or Markdown (.md).`;
    }
    if (file.size === 0) {
      return `File '${file.name}' is empty (0 bytes).`;
    }
    if (file.size > 10 * 1024 * 1024) {
      return `File '${file.name}' exceeds the 10 MB limit.`;
    }
    return null;
  };

  const handleUploadFile = async (file: File, autoExtract: boolean) => {
    const validationError = validateUploadFile(file);
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    setIsUploadingDoc(true);
    setErrorMsg(null);
    try {
      const uploaded = await documentService.uploadDocument(file);
      setDocuments((prev) => [uploaded, ...prev]);
      setSelectedDocId(uploaded.id);
      setSuccessMsg(`Uploaded '${uploaded.filename}' to your Document Library.`);
      if (autoExtract) {
        await runExtractionForDocument(uploaded.id, uploaded.filename);
      } else {
        await Promise.all([refreshDocuments(), refreshProfile()]);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.detail || err.message : 'Document upload failed.'
      );
    } finally {
      setIsUploadingDoc(false);
    }
  };

  const executeDeleteDocument = async (doc: DocumentItem) => {
    setIsDeletingDocument(true);
    setErrorMsg(null);
    try {
      await documentService.deleteDocument(doc.id);
      setPendingDeleteDocument(null);
      if (inspectingDocument?.id === doc.id) {
        setInspectingDocument(null);
      }
      if (sourceDocFilterId === doc.id) {
        setSourceDocFilterId(null);
      }
      setSuccessMsg(`Deleted '${doc.filename}' from your Document Library.`);
      await refreshDocuments();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.detail || err.message : 'Failed to delete document.'
      );
    } finally {
      setIsDeletingDocument(false);
    }
  };

  const handleConfirmAllVisible = async (itemsToConfirm: ProfileItem[]) => {
    if (itemsToConfirm.length === 0) return;
    setIsBatchConfirming(true);
    setErrorMsg(null);
    let confirmedCount = 0;
    try {
      for (const item of itemsToConfirm) {
        await profileService.confirmItem(item.id);
        confirmedCount += 1;
      }
      setSuccessMsg(
        `Confirmed ${confirmedCount} extracted ${confirmedCount === 1 ? 'item' : 'items'}.`
      );
      await refreshProfile();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.detail || err.message : 'Failed while confirming items.'
      );
      await refreshProfile();
    } finally {
      setIsBatchConfirming(false);
    }
  };

  const openExtractModal = async () => {
    setIsExtractModalOpen(true);
    setIsLoadingDocs(true);
    setErrorMsg(null);
    try {
      const docs = await documentService.listDocuments();
      setDocuments(docs);
      if (docs.length > 0) {
        setSelectedDocId(docs[0].id);
      }
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.detail || err.message : 'Failed to load documents.');
    } finally {
      setIsLoadingDocs(false);
    }
  };

  const handleExtractFromDocument = async () => {
    if (!selectedDocId) return;
    await runExtractionForDocument(selectedDocId);
  };

  const handleJumpToPendingReview = (docId?: number) => {
    setSourceDocFilterId(docId ?? null);
    setIsReviewExpanded(true);
    setTimeout(() => {
      document.getElementById('profile-pending-review')?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }, 50);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-16">
      {/* Page Header */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-[-0.025em] text-[var(--text-main)]">
            Knowledge Profile
          </h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            Skills, experience, projects, documents, and career direction in one place.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={openExtractModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:hover:bg-sky-500/25 dark:text-sky-300 border border-sky-200/80 dark:border-sky-500/30 transition-colors cursor-pointer"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <span>Extract from Document</span>
          </button>

          <button
            type="button"
            onClick={() => openAddModal(activeSectionDef?.defaultAddCategory || 'skill')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 transition-colors cursor-pointer"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M12 4v16m8-8H4" />
            </svg>
            <span>Add to profile</span>
          </button>
        </div>
      </header>

      {/* Feedback Alerts */}
      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 text-xs flex items-center justify-between gap-3"
        >
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="font-semibold shrink-0 cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {successMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-xs flex items-center justify-between gap-3">
          <span>{successMsg}</span>
          <button type="button" onClick={() => setSuccessMsg(null)} className="font-semibold shrink-0 cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {extractionNotice && (
        <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs space-y-2">
          <div className="flex items-start justify-between gap-3">
            <p className="font-semibold text-[var(--text-main)]">
              Document analysis complete
              {extractionNotice.filename ? ` (${extractionNotice.filename})` : ''}: added{' '}
              {extractionNotice.extractedCount} new{' '}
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
                Already in profile ({extractionNotice.skippedDuplicates.length}):
              </span>{' '}
              {extractionNotice.skippedDuplicates.join(', ')}
            </p>
          )}
          {extractionNotice.potentialConflicts.length > 0 && (
            <div className="p-3 rounded-lg bg-amber-500/8 border border-amber-500/25 space-y-1.5">
              <p className="font-medium text-amber-800 dark:text-amber-300">
                Differing details found ({extractionNotice.potentialConflicts.length}) — existing items were preserved:
              </p>
              <ul className="space-y-1 text-[11px] text-[var(--text-muted)]">
                {extractionNotice.potentialConflicts.map((conflict) => (
                  <li key={`${conflict.name}-${conflict.category}`}>
                    <span className="font-semibold text-[var(--text-main)]">{conflict.name}:</span>{' '}
                    {conflict.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {extractionNotice.ignoredUnknown.length > 0 && (
            <p className="text-[var(--text-muted)]">
              <span className="font-medium text-rose-600 dark:text-rose-400">
                Ignored unrecognized entries ({extractionNotice.ignoredUnknown.length}):
              </span>{' '}
              {extractionNotice.ignoredUnknown.join(', ')}
            </p>
          )}
        </div>
      )}

      {/* Pending AI Review Banner */}
      <ProfileReviewBanner
        items={inferredList}
        confirmedItems={confirmedList}
        documentsById={documentsById}
        sourceDocFilterId={sourceDocFilterId}
        actionInProgressId={actionInProgressId}
        isBatchConfirming={isBatchConfirming}
        isExpanded={isReviewExpanded}
        onToggleExpand={() => setIsReviewExpanded((prev) => !prev)}
        onClearSourceDocFilter={() => setSourceDocFilterId(null)}
        onInspectDocument={(doc) => setInspectingDocument(doc)}
        onEdit={openEditModal}
        onDismiss={(item) => setPendingDeleteItem(item)}
        onConfirm={handleConfirmItem}
        onConfirmAllVisible={(visible) => void handleConfirmAllVisible(visible)}
      />

      {/* Main Responsive Two-Pane Hub Layout */}
      {isLoading ? (
        <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-12 text-center text-xs text-[var(--text-muted)]">
          Loading your Knowledge Profile...
        </div>
      ) : (
        <div className="flex flex-col lg:flex-row items-start gap-6">
          <ProfileHubNav
            sections={visibleSections}
            activeSection={activeSection}
            onSelectSection={setActiveSection}
            completenessScore={intelligence?.completeness.score ?? completeness.score}
            inferredCount={inferredList.length}
            onReviewPending={() => handleJumpToPendingReview()}
          />

          <div className="flex-1 min-w-0 w-full">
            {activeSection === 'overview' ? (
              <ProfileOverviewPanel
                userEmail={user?.email}
                bio={profile?.bio || ''}
                bioInput={bioInput}
                isEditingBio={isEditingBio}
                isSavingBio={isSavingBio}
                onStartEditBio={() => setIsEditingBio(true)}
                onCancelEditBio={() => {
                  setIsEditingBio(false);
                  setBioInput(profile?.bio || '');
                }}
                onChangeBioInput={setBioInput}
                onSaveBio={handleSaveBio}
                confirmedItems={confirmedList}
                completeness={completeness}
                intelligence={intelligence}
                onNavigateSection={setActiveSection}
                onOpenAddModal={openAddModal}
                onOpenEditModal={openEditModal}
                onInspectItem={(item) => setInspectingItem(item)}
                onReviewPending={() => handleJumpToPendingReview()}
              />
            ) : activeSection === 'documents' ? (
              <ProfileDocumentsPanel
                documents={documents}
                isLoadingDocs={isLoadingDocs}
                isUploading={isUploadingDoc}
                extractingDocId={extractingDocId}
                confirmedItems={confirmedList}
                inferredItems={inferredList}
                onUploadFile={handleUploadFile}
                onExtractDocument={(doc) => runExtractionForDocument(doc.id, doc.filename)}
                onInspectDocument={(doc) => setInspectingDocument(doc)}
                onRequestDeleteDocument={(doc) => setPendingDeleteDocument(doc)}
                onJumpToReview={(docId) => handleJumpToPendingReview(docId)}
              />
            ) : activeSection === 'activity' ? (
              <ProfileActivityPanel
                activities={intelligence?.activities || []}
                suggestions={intelligence?.suggestions || []}
                timeline={intelligence?.timeline}
                allItems={[...confirmedList, ...inferredList]}
                onInspectItem={(item) => setInspectingItem(item)}
                onEditItem={openEditModal}
                onJumpToPendingReview={() => handleJumpToPendingReview()}
              />
            ) : (
              activeSectionDef && (
                <ProfileSectionList
                  key={activeSectionDef.id}
                  section={activeSectionDef}
                  items={sectionItems}
                  documentsById={documentsById}
                  actionInProgressId={actionInProgressId}
                  onAddItem={openAddModal}
                  onInspectItem={(item) => setInspectingItem(item)}
                  onInspectDocument={(doc) => setInspectingDocument(doc)}
                  onEditItem={openEditModal}
                  onDeleteItem={(item) => setPendingDeleteItem(item)}
                />
              )
            )}
          </div>
        </div>
      )}

      {/* Inspect Detail Modal */}
      <ProfileItemDetailModal
        item={inspectingItem}
        documentsById={documentsById}
        onClose={() => setInspectingItem(null)}
        onEdit={openEditModal}
        onRequestDelete={(item) => setPendingDeleteItem(item)}
        onInspectDocument={(doc) => {
          setInspectingItem(null);
          setInspectingDocument(doc);
        }}
      />

      {/* Document Inspector Modal */}
      <ProfileDocumentDetailModal
        document={inspectingDocument}
        linkedItems={[...confirmedList, ...inferredList].filter(
          (i) => i.source_type === 'document' && i.source_id === inspectingDocument?.id
        )}
        onClose={() => setInspectingDocument(null)}
        onExtractDocument={(doc) => runExtractionForDocument(doc.id, doc.filename)}
        onDocumentUpdated={(updatedDoc) =>
          setDocuments((prev) =>
            prev.map((d) => (d.id === updatedDoc.id ? updatedDoc : d))
          )
        }
        onInspectProfileItem={(item) => {
          setInspectingDocument(null);
          setInspectingItem(item);
        }}
      />

      {/* Document Safe Delete Modal */}
      <ProfileDocumentDeleteModal
        document={pendingDeleteDocument}
        linkedConfirmedCount={
          pendingDeleteDocument
            ? confirmedList.filter(
                (i) => i.source_type === 'document' && i.source_id === pendingDeleteDocument.id
              ).length
            : 0
        }
        linkedPendingCount={
          pendingDeleteDocument
            ? inferredList.filter(
                (i) => i.source_type === 'document' && i.source_id === pendingDeleteDocument.id
              ).length
            : 0
        }
        isDeleting={isDeletingDocument}
        onCancel={() => setPendingDeleteDocument(null)}
        onConfirm={() => {
          if (pendingDeleteDocument) {
            void executeDeleteDocument(pendingDeleteDocument);
          }
        }}
      />

      {/* Delete Confirmation Modal */}
      <ProfileDeleteConfirmModal
        item={pendingDeleteItem}
        isDeleting={pendingDeleteItem !== null && actionInProgressId === pendingDeleteItem.id}
        onCancel={() => setPendingDeleteItem(null)}
        onConfirm={() => {
          if (pendingDeleteItem) {
            void executeDeleteItem(pendingDeleteItem);
          }
        }}
      />

      {/* Add / Edit Item Modal */}
      <ProfileItemModal
        key={editingItem ? `edit-${editingItem.id}-${modalSeedCount}` : `add-${modalSeedCount}`}
        isOpen={isItemModalOpen}
        editingItem={editingItem}
        initialValues={modalInitialValues}
        availableSkillSuggestions={availableSkillSuggestions}
        modalError={modalError}
        isSaving={isSavingItem}
        onClose={() => {
          setIsItemModalOpen(false);
          setModalError(null);
        }}
        onSubmit={handleSaveItem}
      />

      {/* Extract From Document Modal */}
      <ProfileExtractModal
        isOpen={isExtractModalOpen}
        documents={documents}
        selectedDocId={selectedDocId}
        isLoadingDocs={isLoadingDocs}
        isUploadingDoc={isUploadingDoc}
        isExtracting={isExtracting}
        onSelectDocId={setSelectedDocId}
        onUploadAndSelect={(file) => handleUploadFile(file, false)}
        onClose={() => setIsExtractModalOpen(false)}
        onExtract={handleExtractFromDocument}
      />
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
