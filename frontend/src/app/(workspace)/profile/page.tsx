'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { Download, FileText, Plus } from 'lucide-react';
import {
  Button,
  Card,
  InlineAlert,
  PageHeader,
  SkeletonCard,
} from '@/components/ui';
import { ProfileActivityPanel } from '@/components/profile/ProfileActivityPanel';
import { ProfileDocumentsPanel } from '@/components/profile/ProfileDocumentsPanel';
import { ProfileHubNav } from '@/components/profile/ProfileHubNav';
import type { ProfileItemFormValues } from '@/components/profile/ProfileItemModal';
import { ProfileOverviewPanel } from '@/components/profile/ProfileOverviewPanel';
import { ProfileReviewBanner } from '@/components/profile/ProfileReviewBanner';
import { ProfileSectionList } from '@/components/profile/ProfileSectionList';

const ProfileDeleteConfirmModal = dynamic(
  () => import('@/components/profile/ProfileDeleteConfirmModal').then((m) => m.ProfileDeleteConfirmModal),
  { ssr: false }
);
const ProfileDocumentDeleteModal = dynamic(
  () => import('@/components/profile/ProfileDocumentDeleteModal').then((m) => m.ProfileDocumentDeleteModal),
  { ssr: false }
);
const ProfileDocumentDetailModal = dynamic(
  () => import('@/components/profile/ProfileDocumentDetailModal').then((m) => m.ProfileDocumentDetailModal),
  { ssr: false }
);
const ProfileExtractModal = dynamic(
  () => import('@/components/profile/ProfileExtractModal').then((m) => m.ProfileExtractModal),
  { ssr: false }
);
const ProfileItemDetailModal = dynamic(
  () => import('@/components/profile/ProfileItemDetailModal').then((m) => m.ProfileItemDetailModal),
  { ssr: false }
);
const ProfileItemModal = dynamic(
  () => import('@/components/profile/ProfileItemModal').then((m) => m.ProfileItemModal),
  { ssr: false }
);
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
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
  const [isExportingPdf, setIsExportingPdf] = useState(false);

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
    try {
      await Promise.all(itemsToConfirm.map((item) => profileService.confirmItem(item.id)));
      const confirmedCount = itemsToConfirm.length;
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

  const handleExportPdf = async () => {
    setIsExportingPdf(true);
    setErrorMsg(null);
    let objectUrl: string | null = null;
    try {
      const { blob, filename } = await profileService.exportPdf();
      objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      setSuccessMsg('Knowledge Profile exported as PDF.');
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.detail || err.message : 'Failed to export Knowledge Profile PDF.'
      );
    } finally {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
      setIsExportingPdf(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-24 sm:pb-12 min-w-0">
      {/* Page Header */}
      <PageHeader
        title="Knowledge Profile"
        description="Skills, experience, projects, documents, and career direction in one place."
        actions={
          <>
            <Button
              variant="secondary"
              size="md"
              onClick={handleExportPdf}
              disabled={isLoading || isExportingPdf}
            >
              <Download className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{isExportingPdf ? 'Exporting PDF...' : 'Export as PDF'}</span>
            </Button>
            <Button variant="secondary" size="md" onClick={openExtractModal}>
              <FileText className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Extract from Document</span>
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={() => openAddModal(activeSectionDef?.defaultAddCategory || 'skill')}
            >
              <Plus className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
              <span>Add to profile</span>
            </Button>
          </>
        }
      />

      {/* Feedback Alerts */}
      {errorMsg && (
        <InlineAlert
          variant="error"
          message={errorMsg}
          onDismiss={() => setErrorMsg(null)}
        />
      )}

      {successMsg && (
        <InlineAlert
          variant="success"
          message={successMsg}
          onDismiss={() => setSuccessMsg(null)}
        />
      )}

      {extractionNotice && (
        <Card variant="default" padding="md" className="text-[13px] space-y-2">
          <div className="flex items-start justify-between gap-3">
            <p className="font-semibold text-[var(--text-main)]">
              Document analysis complete
              {extractionNotice.filename ? ` (${extractionNotice.filename})` : ''}: added{' '}
              {extractionNotice.extractedCount} new{' '}
              {extractionNotice.extractedCount === 1 ? 'suggestion' : 'suggestions'} for review.
            </p>
            <Button variant="ghost" size="sm" onClick={() => setExtractionNotice(null)}>
              Dismiss
            </Button>
          </div>
          {extractionNotice.skippedDuplicates.length > 0 && (
            <p className="text-[12px] text-[var(--text-muted)]">
              <span className="font-medium text-[var(--status-warning-text)]">
                Already in profile ({extractionNotice.skippedDuplicates.length}):
              </span>{' '}
              {extractionNotice.skippedDuplicates.join(', ')}
            </p>
          )}
          {extractionNotice.potentialConflicts.length > 0 && (
            <div className="p-3 rounded-[var(--radius-sm)] bg-[var(--status-warning-bg)] border border-[var(--status-warning-border)] space-y-1.5">
              <p className="text-[12px] font-medium text-[var(--status-warning-text)]">
                Differing details found ({extractionNotice.potentialConflicts.length}) — existing confirmed records were preserved:
              </p>
              <ul className="space-y-1 text-[12px] text-[var(--text-muted)]">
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
            <p className="text-[12px] text-[var(--text-muted)]">
              <span className="font-medium text-[var(--status-danger-text)]">
                Ignored unrecognized entries ({extractionNotice.ignoredUnknown.length}):
              </span>{' '}
              {extractionNotice.ignoredUnknown.join(', ')}
            </p>
          )}
        </Card>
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

      {/* Local Horizontal Profile Navigation (replaces permanent secondary sidebar) */}
      {isLoading ? (
        <div className="space-y-6" aria-busy="true" aria-label="Loading Knowledge Profile">
          <div className="h-10 w-full rounded-[var(--radius-md)] bg-[var(--bg-subtle)] animate-pulse" />
          <SkeletonCard className="min-h-[220px]" />
          <SkeletonCard className="min-h-[160px]" />
        </div>
      ) : (
        <div className="space-y-6">
          <ProfileHubNav
            sections={visibleSections}
            activeSection={activeSection}
            onSelectSection={setActiveSection}
          />

          <div className="min-w-0">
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
      {inspectingItem !== null && (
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
      )}

      {/* Document Inspector Modal */}
      {inspectingDocument !== null && (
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
      )}

      {/* Document Safe Delete Modal */}
      {pendingDeleteDocument !== null && (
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
      )}

      {/* Delete Confirmation Modal */}
      {pendingDeleteItem !== null && (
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
      )}

      {/* Add / Edit Item Modal */}
      {isItemModalOpen && (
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
      )}

      {/* Extract From Document Modal */}
      {isExtractModalOpen && (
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
      )}
    </div>
  );
}

export default function ProfilePage() {
  return (
    <ProtectedRoute>
      <ProfileContent />
    </ProtectedRoute>
  );
}
