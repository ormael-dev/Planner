import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  FileText,
  Upload,
  Plus,
  Search,
  Filter,
  Trash2,
  Bookmark,
  Star,
  Clock,
  BookOpen,
  Download,
  FolderOpen,
  Presentation,
  CheckCircle2,
  Tag,
  LayoutGrid,
  List,
  FileCheck,
  Play,
  RotateCcw
} from 'lucide-react';
import { materialsDb, detectFileType } from '../lib/materialsDb.js';
import DocumentReader from '../components/DocumentReader.jsx';
import CourseBadge from '../components/CourseBadge.jsx';
import EmptyState from '../components/EmptyState.jsx';
import Modal from '../components/Modal.jsx';

export default function MaterialsScreen({ store, onShowSnackbar }) {
  const { activeCourses, courseMap } = store;

  const [materials, setMaterials] = useState([]);
  const [selectedCourseId, setSelectedCourseId] = useState('all');
  const [selectedType, setSelectedType] = useState('all'); // 'all' | 'pdf' | 'docx' | 'ppt' | 'starred'
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list'
  const [searchQuery, setSearchQuery] = useState('');

  // Reader modal state
  const [activeReadingMaterial, setActiveReadingMaterial] = useState(null);

  // Upload modal state
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [uploadForm, setUploadForm] = useState({
    title: '',
    courseId: '',
    file: null,
    fileName: '',
    fileSize: 0,
    fileType: 'pdf'
  });

  const fileInputRef = useRef(null);

  // Load materials from IndexedDB
  const refreshMaterials = async () => {
    try {
      const list = await materialsDb.getAllMaterials();
      setMaterials(list);
    } catch (e) {
      console.warn('Failed to load materials:', e);
    }
  };

  useEffect(() => {
    let active = true;
    async function init() {
      // Show existing library immediately, then seed samples only if needed
      const existing = await materialsDb.getAllMaterials();
      if (active && existing.length > 0) {
        setMaterials(existing);
      }
      const seeded = await materialsDb.seedInitialMaterials();
      if (active) {
        setMaterials(seeded);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, []);

  // Most recently accessed material for the Hero Continue Reading card
  const mostRecentMaterial = useMemo(() => {
    if (materials.length === 0) return null;
    const sorted = [...materials].sort((a, b) => (b.lastOpenedAt || 0) - (a.lastOpenedAt || 0));
    return sorted[0];
  }, [materials]);

  // Filtered materials
  const filteredMaterials = useMemo(() => {
    return materials.filter((m) => {
      // Course filter
      if (selectedCourseId !== 'all') {
        if (m.courseId !== selectedCourseId) return false;
      }

      // Type filter
      if (selectedType === 'starred' && !m.starred) return false;
      if (selectedType === 'pdf' && m.fileType !== 'pdf') return false;
      if (selectedType === 'docx' && m.fileType !== 'docx' && m.fileType !== 'doc') return false;
      if (selectedType === 'ppt' && m.fileType !== 'ppt' && m.fileType !== 'pptx') return false;

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTitle = m.title?.toLowerCase().includes(q);
        const matchFile = m.fileName?.toLowerCase().includes(q);
        const matchNotes = Object.values(m.notes || {}).some((n) => n.toLowerCase().includes(q));
        if (!matchTitle && !matchFile && !matchNotes) return false;
      }
      return true;
    });
  }, [materials, selectedCourseId, selectedType, searchQuery]);

  // File selection handler (PDF, DOCX, DOC, PPT, PPTX)
  const handleFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const name = file.name;
    const fileType = detectFileType(name);
    const cleanTitle = name.replace(/\.[^/.]+$/, '').replace(/[_\\-]/g, ' ');

    setUploadForm((prev) => ({
      ...prev,
      file,
      fileName: name,
      title: prev.title || cleanTitle,
      fileSize: file.size,
      fileType,
      courseId: prev.courseId || activeCourses[0]?.id || ''
    }));
  };

  // Save new uploaded material
  const handleSaveUpload = async (e) => {
    e.preventDefault();
    if (!uploadForm.file) {
      alert('Please select a file to upload.');
      return;
    }

    try {
      const buffer = await uploadForm.file.arrayBuffer();
      const saved = await materialsDb.saveMaterial({
        title: uploadForm.title.trim() || uploadForm.fileName,
        fileName: uploadForm.fileName,
        fileType: uploadForm.fileType,
        fileSize: uploadForm.fileSize,
        courseId: uploadForm.courseId,
        data: buffer,
        uploadedAt: Date.now(),
        lastOpenedAt: Date.now(),
        lastPage: 1,
        totalPages: 1,
        bookmarks: [],
        notes: {}
      });

      setIsUploadModalOpen(false);
      setUploadForm({
        title: '',
        courseId: '',
        file: null,
        fileName: '',
        fileSize: 0,
        fileType: 'pdf'
      });
      await refreshMaterials();
      if (onShowSnackbar) {
        onShowSnackbar(`Added "${saved.title}"`);
      }
    } catch (err) {
      alert('Failed to store document: ' + err.message);
    }
  };

  // Delete material
  const handleDelete = async (id, title) => {
    if (confirm(`Delete "${title}"?`)) {
      await materialsDb.deleteMaterial(id);
      await refreshMaterials();
      if (onShowSnackbar) onShowSnackbar(`Deleted "${title}"`);
    }
  };

  // Toggle star
  const handleToggleStar = async (material, e) => {
    e.stopPropagation();
    const updated = await materialsDb.updateMaterialMeta(material.id, {
      starred: !material.starred
    });
    setMaterials((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
  };

  // Helper format file size
  const formatSize = (bytes) => {
    if (!bytes) return '0 KB';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  // Icon helper based on file type
  const renderDocIcon = (type, size = 20) => {
    if (type === 'docx' || type === 'doc') {
      return <FileCheck size={size} />;
    }
    if (type === 'ppt' || type === 'pptx') {
      return <Presentation size={size} />;
    }
    return <FileText size={size} />;
  };

  const getDocTypeBadgeStyle = (type) => {
    if (type === 'docx' || type === 'doc') {
      return 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20';
    }
    if (type === 'ppt' || type === 'pptx') {
      return 'bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/20';
    }
    return 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20';
  };

  const getDocTypeLabel = (type) => {
    if (type === 'docx' || type === 'doc') return 'DOCX';
    if (type === 'pptx' || type === 'ppt') return 'PPTX';
    return 'PDF';
  };

  return (
    <div className="space-y-4 pb-24">
      {/* Top Header */}
      <div className="flex items-center justify-between pt-1">
        <div>
          <span className="text-xs uppercase tracking-wider text-[#6B6B6B] dark:text-[#9A9A9A] font-semibold">
            Study Reader &amp; Library
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-black dark:text-white">
            Course Materials
          </h1>
        </div>

        <button
          onClick={() => {
            setUploadForm({
              title: '',
              courseId: activeCourses[0]?.id || '',
              file: null,
              fileName: '',
              fileSize: 0,
              fileType: 'pdf'
            });
            setIsUploadModalOpen(true);
          }}
          className="flex items-center space-x-1.5 px-3.5 py-2 bg-black text-white dark:bg-white dark:text-black rounded-xl text-xs font-bold touch-target shadow-sm transition-transform active:scale-95"
        >
          <Upload size={16} />
          <span>Add Document</span>
        </button>
      </div>

      {/* Hero "Continue Reading" Card (Acrobat/Apple Books style) */}
      {mostRecentMaterial && (
        <div
          onClick={() => setActiveReadingMaterial(mostRecentMaterial)}
          className="bg-black text-white dark:bg-white dark:text-black rounded-2xl p-4 cursor-pointer shadow-md transition-transform active:scale-[0.99] flex flex-col justify-between"
        >
          <div className="flex items-start justify-between">
            <div className="flex items-center space-x-2">
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/20 dark:bg-black/10">
                Continue Reading
              </span>
              <span className="text-[10px] opacity-75">
                {getDocTypeLabel(mostRecentMaterial.fileType)}
              </span>
            </div>
            <div className="flex items-center space-x-1 text-xs font-bold underline">
              <span>Resume</span>
              <Play size={12} fill="currentColor" />
            </div>
          </div>

          <div className="my-2.5">
            <h2 className="text-base sm:text-lg font-bold truncate">
              {mostRecentMaterial.title}
            </h2>
            <div className="text-xs opacity-75 truncate mt-0.5">
              {mostRecentMaterial.fileName}
            </div>
          </div>

          {/* Progress bar and page badge */}
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5 font-medium">
              <span>Page {mostRecentMaterial.lastPage || 1} of {mostRecentMaterial.totalPages || 1}</span>
              <span>
                {mostRecentMaterial.totalPages > 1
                  ? `${Math.round(((mostRecentMaterial.lastPage || 1) / mostRecentMaterial.totalPages) * 100)}%`
                  : 'Ready'}
              </span>
            </div>
            <div className="w-full bg-white/20 dark:bg-black/15 h-1.5 rounded-full overflow-hidden">
              <div
                className="bg-white dark:bg-black h-full transition-all duration-300"
                style={{
                  width: `${
                    mostRecentMaterial.totalPages > 1
                      ? Math.min(100, Math.round(((mostRecentMaterial.lastPage || 1) / mostRecentMaterial.totalPages) * 100))
                      : 10
                  }%`
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Search & Layout View Toggle Bar */}
      <div className="flex items-center space-x-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 text-[#6B6B6B] dark:text-[#9A9A9A]" size={16} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search slides, Word docs, notes..."
            className="w-full bg-[#FAFAFA] dark:bg-[#121212] border border-[#E5E5E5] dark:border-[#262626] rounded-xl pl-9 pr-4 py-2 text-xs outline-none focus:border-black dark:focus:border-white transition-colors"
          />
        </div>

        {/* Grid vs List Toggle */}
        <div className="flex items-center border border-[#E5E5E5] dark:border-[#262626] rounded-xl p-0.5 bg-[#FAFAFA] dark:bg-[#121212]">
          <button
            onClick={() => setViewMode('grid')}
            className={`p-1.5 rounded-lg transition-colors ${
              viewMode === 'grid' ? 'bg-black text-white dark:bg-white dark:text-black' : 'text-[#6B6B6B] dark:text-[#9A9A9A]'
            }`}
            title="Grid View"
          >
            <LayoutGrid size={16} />
          </button>
          <button
            onClick={() => setViewMode('list')}
            className={`p-1.5 rounded-lg transition-colors ${
              viewMode === 'list' ? 'bg-black text-white dark:bg-white dark:text-black' : 'text-[#6B6B6B] dark:text-[#9A9A9A]'
            }`}
            title="List View"
          >
            <List size={16} />
          </button>
        </div>
      </div>

      {/* Format Category Filter Tabs */}
      <div className="flex items-center space-x-1.5 overflow-x-auto no-scrollbar pb-1 text-xs">
        {[
          { id: 'all', label: 'All Files' },
          { id: 'pdf', label: 'PDFs' },
          { id: 'docx', label: 'Word (.docx)' },
          { id: 'ppt', label: 'Slides (.pptx)' },
          { id: 'starred', label: '★ Starred' }
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setSelectedType(tab.id)}
            className={`px-3 py-1.5 rounded-full font-semibold whitespace-nowrap transition-colors ${
              selectedType === tab.id
                ? 'bg-black text-white dark:bg-white dark:text-black'
                : 'bg-[#F2F2F2] dark:bg-[#1A1A1A] text-[#6B6B6B] dark:text-[#9A9A9A]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Course Filter Pills */}
      {activeCourses.length > 0 && (
        <div className="flex items-center space-x-1.5 overflow-x-auto no-scrollbar pb-1 text-xs">
          <button
            onClick={() => setSelectedCourseId('all')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap border transition-colors ${
              selectedCourseId === 'all'
                ? 'border-black dark:border-white font-bold'
                : 'border-[#E5E5E5] dark:border-[#262626] text-[#6B6B6B]'
            }`}
          >
            All Courses
          </button>
          {activeCourses.map((c) => (
            <button
              key={c.id}
              onClick={() => setSelectedCourseId(c.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap border transition-colors ${
                selectedCourseId === c.id
                  ? 'border-black dark:border-white font-bold'
                  : 'border-[#E5E5E5] dark:border-[#262626] text-[#6B6B6B]'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}

      {/* Materials Content View (Grid or List) */}
      {filteredMaterials.length === 0 ? (
        <EmptyState
          icon={FolderOpen}
          title="No documents found"
          description="Store your lecture PDFs, Word documents (.docx), and PowerPoint slide decks (.pptx). Includes modern study reader controls and reading position sync."
          actionText="Add a Document"
          onAction={() => setIsUploadModalOpen(true)}
        />
      ) : viewMode === 'grid' ? (
        /* ================= GRID VIEW ================= */
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {filteredMaterials.map((mat) => {
            const course = courseMap.get(mat.courseId);
            const progressPercent = mat.totalPages > 1
              ? Math.min(100, Math.round(((mat.lastPage || 1) / mat.totalPages) * 100))
              : 0;

            return (
              <div
                key={mat.id}
                onClick={() => setActiveReadingMaterial(mat)}
                className="bg-white dark:bg-[#121212] border border-[#E5E5E5] dark:border-[#262626] rounded-2xl p-4 cursor-pointer hover:border-black/40 dark:hover:border-white/40 transition-all shadow-xs flex flex-col justify-between active:scale-[0.99] group"
              >
                <div>
                  <div className="flex items-start justify-between">
                    {/* Badge Icon */}
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 font-bold border ${getDocTypeBadgeStyle(
                        mat.fileType
                      )}`}
                    >
                      {renderDocIcon(mat.fileType, 20)}
                    </div>

                    {/* Star & Delete Action Buttons */}
                    <div className="flex items-center space-x-1" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={(e) => handleToggleStar(mat, e)}
                        className={`p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 ${
                          mat.starred ? 'text-amber-500' : 'text-[#6B6B6B]'
                        }`}
                        title={mat.starred ? 'Starred' : 'Star'}
                      >
                        <Star size={16} fill={mat.starred ? 'currentColor' : 'none'} />
                      </button>
                      <button
                        onClick={() => handleDelete(mat.id, mat.title)}
                        className="p-1 text-[#6B6B6B] hover:text-red-500 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
                        title="Delete"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>

                  {/* Document Title & Meta */}
                  <div className="mt-3">
                    <h3 className="text-sm font-bold text-black dark:text-white line-clamp-2 leading-snug group-hover:underline">
                      {mat.title}
                    </h3>
                    <div className="text-[11px] text-[#6B6B6B] dark:text-[#9A9A9A] truncate mt-1">
                      {mat.fileName}
                    </div>
                  </div>

                  <div className="flex items-center space-x-2 mt-2">
                    {course ? (
                      <CourseBadge course={course} />
                    ) : (
                      <span className="text-[10px] uppercase font-bold text-[#6B6B6B] dark:text-[#9A9A9A] border border-[#E5E5E5] dark:border-[#262626] px-1.5 py-0.5 rounded">
                        General
                      </span>
                    )}
                    <span className="text-[11px] text-[#6B6B6B] dark:text-[#9A9A9A]">
                      {formatSize(mat.fileSize)}
                    </span>
                  </div>
                </div>

                {/* Bottom Reading Progress */}
                <div className="mt-4 pt-3 border-t border-[#E5E5E5] dark:border-[#262626]">
                  <div className="flex items-center justify-between text-xs text-[#6B6B6B] dark:text-[#9A9A9A] mb-1.5">
                    <div className="flex items-center space-x-1">
                      <BookOpen size={13} />
                      <span>Page {mat.lastPage || 1} / {mat.totalPages || 1}</span>
                    </div>
                    <span className="font-bold text-black dark:text-white text-[11px]">
                      {progressPercent > 0 ? `${progressPercent}%` : 'New'}
                    </span>
                  </div>
                  <div className="w-full bg-[#E5E5E5] dark:bg-[#262626] h-1 rounded-full overflow-hidden">
                    <div
                      className="bg-black dark:bg-white h-full transition-all"
                      style={{ width: `${Math.max(5, progressPercent)}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* ================= COMPACT LIST VIEW ================= */
        <div className="divide-y divide-[#E5E5E5] dark:divide-[#262626] border-y border-[#E5E5E5] dark:border-[#262626]">
          {filteredMaterials.map((mat) => {
            const course = courseMap.get(mat.courseId);
            return (
              <div
                key={mat.id}
                onClick={() => setActiveReadingMaterial(mat)}
                className="py-3 px-2 flex items-center justify-between hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer transition-colors"
              >
                <div className="flex items-center space-x-3 min-w-0 flex-1 pr-3">
                  <div className={`p-2 rounded-lg border ${getDocTypeBadgeStyle(mat.fileType)}`}>
                    {renderDocIcon(mat.fileType, 18)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h4 className="text-xs font-bold text-black dark:text-white truncate">
                      {mat.title}
                    </h4>
                    <div className="flex items-center space-x-2 text-[10px] text-[#6B6B6B] dark:text-[#9A9A9A] mt-0.5">
                      <span className="font-semibold uppercase">{getDocTypeLabel(mat.fileType)}</span>
                      <span>•</span>
                      <span>Page {mat.lastPage || 1} of {mat.totalPages || 1}</span>
                      <span>•</span>
                      <span>{formatSize(mat.fileSize)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center space-x-1" onClick={(e) => e.stopPropagation()}>
                  <button
                    onClick={(e) => handleToggleStar(mat, e)}
                    className={`p-1.5 rounded-lg ${mat.starred ? 'text-amber-500' : 'text-[#6B6B6B]'}`}
                  >
                    <Star size={16} fill={mat.starred ? 'currentColor' : 'none'} />
                  </button>
                  <button
                    onClick={() => handleDelete(mat.id, mat.title)}
                    className="p-1.5 text-[#6B6B6B] hover:text-red-500 rounded-lg"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Upload Document Modal */}
      <Modal
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        title="Add Document to Library"
      >
        <form onSubmit={handleSaveUpload} className="space-y-4">
          <div>
            <label className="block text-xs uppercase tracking-wider font-bold mb-1.5">
              Select Document File
            </label>
            <input
              type="file"
              ref={fileInputRef}
              accept=".pdf,.docx,.doc,.pptx,.ppt"
              onChange={handleFileSelect}
              className="w-full text-xs file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border file:border-black file:text-xs file:font-bold file:bg-black file:text-white dark:file:bg-white dark:file:text-black cursor-pointer"
            />
            <p className="text-[11px] text-[#6B6B6B] dark:text-[#9A9A9A] mt-1.5">
              Supports Word documents (.docx), PDFs (.pdf), and PowerPoint presentations (.pptx, .ppt).
            </p>
          </div>

          <div>
            <label className="block text-xs uppercase tracking-wider font-bold mb-1.5">
              Display Title
            </label>
            <input
              type="text"
              value={uploadForm.title}
              onChange={(e) => setUploadForm({ ...uploadForm, title: e.target.value })}
              placeholder="e.g. Chapter 4 - Operating Systems"
              className="w-full bg-[#FAFAFA] dark:bg-[#121212] border border-[#E5E5E5] dark:border-[#262626] rounded-xl px-3 py-2 text-xs outline-none focus:border-black dark:focus:border-white font-medium"
            />
          </div>

          <div>
            <label className="block text-xs uppercase tracking-wider font-bold mb-1.5">
              Course Tag (Optional)
            </label>
            <select
              value={uploadForm.courseId}
              onChange={(e) => setUploadForm({ ...uploadForm, courseId: e.target.value })}
              className="w-full bg-[#FAFAFA] dark:bg-[#121212] border border-[#E5E5E5] dark:border-[#262626] rounded-xl px-3 py-2 text-xs outline-none focus:border-black dark:focus:border-white"
            >
              <option value="">General (No Course)</option>
              {activeCourses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code || 'No code'})
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end space-x-2 pt-2">
            <button
              type="button"
              onClick={() => setIsUploadModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-[#E5E5E5] dark:border-[#262626] text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!uploadForm.file}
              className="px-5 py-2 bg-black text-white dark:bg-white dark:text-black rounded-xl text-xs font-bold disabled:opacity-40"
            >
              Store Document
            </button>
          </div>
        </form>
      </Modal>

      {/* Built-in Fullscreen Document Reader */}
      {activeReadingMaterial && (
        <DocumentReader
          material={activeReadingMaterial}
          onClose={() => {
            setActiveReadingMaterial(null);
            refreshMaterials();
          }}
          onUpdateMaterial={(updated) => {
            setMaterials((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
          }}
          onShowSnackbar={onShowSnackbar}
        />
      )}
    </div>
  );
}