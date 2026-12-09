import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Bookmark,
  BookmarkCheck,
  FileText,
  Moon,
  Sun,
  Download,
  Grid,
  Edit3,
  X,
  Presentation,
  Check,
  RotateCcw,
  Eye,
  Search,
  Type,
  BookOpen,
  FileCheck,
  Lock,
  Unlock,
  Volume2,
  Square,
  RotateCw,
  Maximize2,
  Minimize2,
  MoreVertical,
  SlidersHorizontal,
  Smartphone
} from 'lucide-react';
import { parsePPTX } from '../lib/pptxParser.js';
import { parseDOCX } from '../lib/docxParser.js';
import { materialsDb } from '../lib/materialsDb.js';
import { silentModeService } from '../lib/silentMode.js';

// Configure PDF.js worker
if (typeof window !== 'undefined') {
  pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
}

export default function DocumentReader({
  material,
  onClose,
  onUpdateMaterial,
  onShowSnackbar
}) {
  const isPPT = material.fileType === 'ppt' || material.fileType === 'pptx';
  const isDOCX = material.fileType === 'docx' || material.fileType === 'doc' || material.fileName?.toLowerCase().endsWith('.docx') || material.fileName?.toLowerCase().endsWith('.doc');
  const isPDF = !isPPT && !isDOCX;

  // Navigation state (restores last read page)
  const [currentPage, setCurrentPage] = useState(() => Math.max(1, material.lastPage || 1));
  const [totalPages, setTotalPages] = useState(() => material.totalPages || 1);

  // Lock Reading Mode State (Prevents accidental swipe/movement)
  const [isReadingLocked, setIsReadingLocked] = useState(false);

  // Aspect Ratio & Auto-Fit Mode: 'fitWidth' | 'fitPage' | 'custom'
  const [fitMode, setFitMode] = useState('fitWidth');

  // Page Rotation: 0, 90, 180, 270 degrees
  const [pageRotation, setPageRotation] = useState(0);

  // Fullscreen State
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Text-To-Speech (TTS) Read Aloud State
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [ttsRate, setTtsRate] = useState(() => {
    if (typeof localStorage !== 'undefined') {
      const saved = parseFloat(localStorage.getItem('planner_tts_rate'));
      return Number.isFinite(saved) ? saved : 1.0;
    }
    return 1.0;
  });
  const [autoAdvanceTTS, setAutoAdvanceTTS] = useState(() => {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem('planner_tts_auto_advance') === 'true';
    }
    return false;
  });

  // Reader Themes: 'light' (clean white) | 'sepia' (warm paper) | 'night' (oled dark)
  const [readerTheme, setReaderTheme] = useState(() => {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem('planner_reader_theme') || 'light';
    }
    return 'light';
  });

  // Font Scaling & Typography (DOCX and PPT)
  const [fontScale, setFontScale] = useState(100);
  const [fontSerif, setFontSerif] = useState(false);

  // Zoom & Pan State (Works for PDF, PPT, and DOCX)
  const [scale, setScale] = useState(1.0);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef({ x: 0, y: 0, panX: 0, panY: 0 });

  // Drawers & Modals
  const [showToolsDrawer, setShowToolsDrawer] = useState(false);
  const [showThumbnails, setShowThumbnails] = useState(false);
  const [showNotesDrawer, setShowNotesDrawer] = useState(false);
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [focusedImage, setFocusedImage] = useState(null);
  const [bookmarks, setBookmarks] = useState(() => material.bookmarks || []);
  const [pageNotes, setPageNotes] = useState(() => material.notes || {});
  const [currentNoteText, setCurrentNoteText] = useState('');

  // Parsed documents
  const [pptxSlides, setPptxSlides] = useState([]);
  const [docxData, setDocxData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const canvasRef = useRef(null);
  const pdfDocRef = useRef(null);
  const renderTaskRef = useRef(null);
  const containerRef = useRef(null);
  const viewportRef = useRef(null);

  // Save theme preference
  const changeTheme = (newTheme) => {
    setReaderTheme(newTheme);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('planner_reader_theme', newTheme);
    }
  };

  // Reset pan
  const resetPanAndZoom = useCallback(() => {
    setPan({ x: 0, y: 0 });
  }, []);

  // Sync current note text with current page
  useEffect(() => {
    setCurrentNoteText(pageNotes[currentPage] || '');
  }, [currentPage, pageNotes]);

  // Persist last read page and metadata
  const saveProgress = useCallback(async (pageNum) => {
    try {
      await materialsDb.updateMaterialMeta(material.id, {
        lastPage: pageNum,
        lastOpenedAt: Date.now()
      });
      if (onUpdateMaterial) {
        onUpdateMaterial({ ...material, lastPage: pageNum });
      }
    } catch (e) {
      console.warn('Failed to save reading progress:', e);
    }
  }, [material, onUpdateMaterial]);

  // Handle page change with lock check
  const handlePageChange = useCallback((newPage, bypassLock = false) => {
    if (isReadingLocked && !bypassLock) {
      if (onShowSnackbar) {
        onShowSnackbar('🔒 Screen is locked. Tap lock icon to unlock.');
      }
      return;
    }
    const clamped = Math.max(1, Math.min(newPage, totalPages));
    setCurrentPage(clamped);
    setPan({ x: 0, y: 0 });
    saveProgress(clamped);

    // Stop speaking when turning page
    silentModeService.stopSpeaking().catch(() => {});
    setIsSpeaking(false);
  }, [isReadingLocked, totalPages, saveProgress, onShowSnackbar]);

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (showNotesDrawer || showSearchModal || showToolsDrawer) return;
      if (isReadingLocked) return;

      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
        handlePageChange(currentPage + 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        handlePageChange(currentPage - 1);
      } else if (e.key === 'Escape') {
        if (focusedImage) setFocusedImage(null);
        else if (showThumbnails) setShowThumbnails(false);
        else if (showNotesDrawer) setShowNotesDrawer(false);
        else if (showToolsDrawer) setShowToolsDrawer(false);
        else if (showSearchModal) setShowSearchModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentPage, handlePageChange, isReadingLocked, focusedImage, showThumbnails, showNotesDrawer, showToolsDrawer, showSearchModal]);

  // Fullscreen event listener
  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  // Load Document (depends only on material.id so page/note updates never reload the file)
  useEffect(() => {
    let isCancelled = false;
    setIsLoading(true);
    setErrorMsg('');

    async function loadDoc() {
      try {
        let buffer = material.data;
        if (!buffer) {
          buffer = await materialsDb.getMaterialData(material.id);
        }
        if (buffer instanceof Blob) {
          buffer = await buffer.arrayBuffer();
        }

        if (!buffer) {
          throw new Error('Document file data not available');
        }

        if (isDOCX) {
          const res = await parseDOCX(buffer);
          if (isCancelled) return;
          if (res.success) {
            setDocxData(res);
            setTotalPages(res.totalPages || 1);
            const initialPage = Math.min(Math.max(1, material.lastPage || 1), res.totalPages || 1);
            setCurrentPage(initialPage);
          } else {
            setErrorMsg(res.error || 'Unable to parse Word document.');
          }
        } else if (isPPT) {
          const res = await parsePPTX(buffer);
          if (isCancelled) return;
          if (res.success) {
            setPptxSlides(res.slides);
            setTotalPages(res.totalSlides);
            const initialPage = Math.min(Math.max(1, material.lastPage || 1), res.totalSlides);
            setCurrentPage(initialPage);
          } else {
            setErrorMsg(res.error || 'Unable to parse PPTX presentation.');
          }
        } else {
          // Clone buffer so PDF.js worker transfer never detaches the source buffer
          const pdfBytes = new Uint8Array(buffer).slice();
          const loadingTask = pdfjsLib.getDocument({
            data: pdfBytes
          });

          const pdf = await loadingTask.promise;
          if (isCancelled) return;
          pdfDocRef.current = pdf;
          setTotalPages(pdf.numPages);

          const initialPage = Math.min(Math.max(1, material.lastPage || 1), pdf.numPages);
          setCurrentPage(initialPage);
        }
      } catch (err) {
        if (!isCancelled) {
          console.error('Document load error:', err);
          setErrorMsg(err.message || 'Error loading document');
        }
      } finally {
        if (!isCancelled) setIsLoading(false);
      }
    }

    loadDoc();

    return () => {
      isCancelled = true;
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
      }
      silentModeService.stopSpeaking().catch(() => {});
    };
  }, [material.id, isPPT, isDOCX]);

  // Compute responsive auto-fit scale based on viewport & document ratio
  const calculateAutoFitScale = useCallback((rawWidth, rawHeight) => {
    if (!viewportRef.current) return 1.0;
    const paddingX = window.innerWidth < 640 ? 16 : 32;
    const paddingY = window.innerWidth < 640 ? 16 : 32;
    const containerW = Math.max(260, viewportRef.current.clientWidth - paddingX);
    const containerH = Math.max(260, viewportRef.current.clientHeight - paddingY);

    if (fitMode === 'fitPage') {
      return parseFloat(Math.min(containerW / rawWidth, containerH / rawHeight).toFixed(2));
    }
    // Default fitWidth: scales so width fits 100% of the screen without cutting edges
    return parseFloat((containerW / rawWidth).toFixed(2));
  }, [fitMode]);

  // Render PDF Page onto Canvas with Dynamic Aspect Ratio Auto-Fit
  useEffect(() => {
    if (isLoading || !isPDF || !pdfDocRef.current || !canvasRef.current) return;

    let isCancelled = false;

    async function renderPage() {
      try {
        if (renderTaskRef.current) {
          renderTaskRef.current.cancel();
        }

        const page = await pdfDocRef.current.getPage(currentPage);
        if (isCancelled) return;

        const effectiveRotation = (page.rotate + pageRotation) % 360;
        const unscaledViewport = page.getViewport({ scale: 1.0, rotation: effectiveRotation });

        // Auto-detect optimal scale if fitMode is active
        let activeScale = scale;
        if (fitMode !== 'custom') {
          activeScale = calculateAutoFitScale(unscaledViewport.width, unscaledViewport.height);
          if (Math.abs(activeScale - scale) > 0.01) {
            setScale(activeScale);
          }
        }

        const viewport = page.getViewport({ scale: activeScale, rotation: effectiveRotation });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');

        const pixelRatio = window.devicePixelRatio || 1;
        canvas.width = Math.floor(viewport.width * pixelRatio);
        canvas.height = Math.floor(viewport.height * pixelRatio);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

        const renderContext = {
          canvasContext: ctx,
          viewport: viewport
        };

        const renderTask = page.render(renderContext);
        renderTaskRef.current = renderTask;
        await renderTask.promise;
      } catch (err) {
        if (err.name !== 'RenderingCancelledException') {
          console.error('Page render error:', err);
        }
      }
    }

    renderPage();

    return () => {
      isCancelled = true;
    };
  }, [currentPage, scale, fitMode, pageRotation, isPDF, isLoading, calculateAutoFitScale]);

  // Handle Resize to re-check fit ratio
  useEffect(() => {
    const handleResize = () => {
      if (fitMode !== 'custom' && isPDF && pdfDocRef.current) {
        pdfDocRef.current.getPage(currentPage).then((page) => {
          const unscaled = page.getViewport({ scale: 1.0, rotation: (page.rotate + pageRotation) % 360 });
          setScale(calculateAutoFitScale(unscaled.width, unscaled.height));
        });
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [fitMode, isPDF, currentPage, pageRotation, calculateAutoFitScale]);

  // Interactive Pan / Drag Handling (Mouse & Touch) - Blocked when Locked
  const handlePointerDown = (e) => {
    if (isReadingLocked) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (e.target.tagName === 'BUTTON' || e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;

    setIsPanning(true);
    panStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  };

  const handlePointerMove = (e) => {
    if (!isPanning || isReadingLocked) return;
    const dx = e.clientX - panStartRef.current.x;
    const dy = e.clientY - panStartRef.current.y;
    setPan({
      x: panStartRef.current.panX + dx,
      y: panStartRef.current.panY + dy
    });
  };

  const handlePointerUp = (e) => {
    if (!isPanning) return;
    setIsPanning(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  };

  // Extract readable text content for a given page (PDF, DOCX, or PPTX)
  const extractPageText = useCallback(async (pageNum) => {
    let contentText = '';

    if (isDOCX) {
      const targetPage = docxData?.pages?.[pageNum - 1];
      if (targetPage?.elements) {
        contentText = targetPage.elements
          .map((el) => {
            if (el.runs) return el.runs.map((r) => r.text).join(' ');
            if (el.rows) return el.rows.map((row) => row.join(', ')).join('. ');
            return el.text || '';
          })
          .join('. ');
      }
    } else if (isPPT) {
      const targetSlide = pptxSlides?.[pageNum - 1];
      if (targetSlide) {
        const parts = [];
        if (targetSlide.title) parts.push(targetSlide.title);
        if (targetSlide.bullets?.length) parts.push(targetSlide.bullets.join('. '));
        if (targetSlide.notes) parts.push('Speaker notes: ' + targetSlide.notes);
        contentText = parts.join('. ');
      }
    } else if (pdfDocRef.current) {
      try {
        const page = await pdfDocRef.current.getPage(pageNum);
        const textContent = await page.getTextContent();
        contentText = textContent.items
          .map((item) => item.str || '')
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();
      } catch (err) {
        console.warn('PDF text extraction error:', err);
      }
    }

    const noteText = pageNotes[pageNum] ? `Your study notes: ${pageNotes[pageNum]}` : '';
    const combined = [contentText.trim(), noteText].filter(Boolean).join('. ');
    return combined.trim();
  }, [isDOCX, isPPT, docxData, pptxSlides, pageNotes]);

  const speakPage = useCallback(async (pageNum, rateOverride = ttsRate) => {
    const textToSpeak = await extractPageText(pageNum);

    if (!textToSpeak) {
      setIsSpeaking(false);
      if (onShowSnackbar) {
        onShowSnackbar('No readable text found inside this page (it may be a scanned image).');
      }
      return;
    }

    setIsSpeaking(true);
    if (onShowSnackbar) onShowSnackbar(`🔊 Reading page ${pageNum} aloud (${rateOverride}x)...`);

    try {
      const res = await silentModeService.speakText(textToSpeak, {
        rate: rateOverride,
        onEnd: () => {
          handleTtsFinishedRef.current?.();
        }
      });
      if (res && res.speaking === false) {
        setIsSpeaking(false);
      }
    } catch (err) {
      console.warn('TTS error:', err);
      setIsSpeaking(false);
    }
  }, [extractPageText, ttsRate, onShowSnackbar]);

  const handleTtsFinishedRef = useRef(null);
  handleTtsFinishedRef.current = () => {
    if (autoAdvanceTTS && currentPage < totalPages && !isReadingLocked) {
      const nextPage = currentPage + 1;
      setCurrentPage(nextPage);
      setPan({ x: 0, y: 0 });
      saveProgress(nextPage);
      speakPage(nextPage);
    } else {
      setIsSpeaking(false);
    }
  };

  useEffect(() => {
    const unsub = silentModeService.addTtsFinishedListener(() => {
      handleTtsFinishedRef.current?.();
    });
    return () => unsub();
  }, []);

  // Text-To-Speech (TTS) Read Aloud Feature (uses Native Android TTS on device)
  const handleToggleTTS = async () => {
    if (isSpeaking) {
      await silentModeService.stopSpeaking();
      setIsSpeaking(false);
      if (onShowSnackbar) onShowSnackbar('Stopped reading aloud');
      return;
    }

    await speakPage(currentPage);
  };

  // Bookmark toggle
  const toggleBookmark = async () => {
    const isBookmarked = bookmarks.includes(currentPage);
    const newBookmarks = isBookmarked
      ? bookmarks.filter((p) => p !== currentPage)
      : [...bookmarks, currentPage].sort((a, b) => a - b);

    setBookmarks(newBookmarks);
    await materialsDb.updateMaterialMeta(material.id, { bookmarks: newBookmarks });
    if (onShowSnackbar) {
      onShowSnackbar(isBookmarked ? `Removed page ${currentPage} bookmark` : `Bookmarked page ${currentPage}`);
    }
  };

  // Save current note
  const handleSaveNote = async () => {
    const updatedNotes = {
      ...pageNotes,
      [currentPage]: currentNoteText.trim()
    };
    if (!currentNoteText.trim()) {
      delete updatedNotes[currentPage];
    }
    setPageNotes(updatedNotes);
    await materialsDb.updateMaterialMeta(material.id, { notes: updatedNotes });
    if (onShowSnackbar) onShowSnackbar(`Notes saved for page ${currentPage}`);
    setShowNotesDrawer(false);
  };

  // Download document
  const handleDownload = () => {
    try {
      const mime = isDOCX
        ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        : isPPT
        ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
        : 'application/pdf';

      const blob = new Blob([material.data], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = material.fileName || (isDOCX ? 'document.docx' : isPPT ? 'presentation.pptx' : 'document.pdf');
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e) {
      console.warn('Download error:', e);
    }
  };

  // Search in document
  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase();
    const matches = [];

    if (isDOCX && docxData?.pages) {
      docxData.pages.forEach((p, idx) => {
        const text = (p.elements || []).map((b) => (b.runs ? b.runs.map((r) => r.text).join('') : b.text || '')).join(' ').toLowerCase();
        if (text.includes(q)) {
          matches.push({ page: idx + 1, snippet: p.title || `Page ${idx + 1}` });
        }
      });
    } else if (isPPT && pptxSlides) {
      pptxSlides.forEach((s, idx) => {
        const text = [s.title, ...(s.bullets || []), s.notes || ''].join(' ').toLowerCase();
        if (text.includes(q)) {
          matches.push({ page: idx + 1, snippet: s.title || `Slide ${idx + 1}` });
        }
      });
    }

    return matches;
  }, [searchQuery, isDOCX, docxData, isPPT, pptxSlides]);

  const currentSlide = pptxSlides[currentPage - 1];
  const currentDocxPage = docxData?.pages?.[currentPage - 1];
  const isBookmarked = bookmarks.includes(currentPage);
  const hasNote = !!pageNotes[currentPage];
  const isViewModified = pan.x !== 0 || pan.y !== 0;

  // Color theme classes
  const themeClasses = {
    light: 'bg-[#F4F4F5] text-black',
    sepia: 'bg-[#F5EEDC] text-[#342416]',
    night: 'bg-[#0A0A0A] text-[#E0E0E0]'
  }[readerTheme] || 'bg-[#F4F4F5] text-black';

  const cardThemeClasses = {
    light: 'bg-white border-[#E5E5E5] text-black',
    sepia: 'bg-[#FAF3E6] border-[#E5DBC5] text-[#2B1B0E]',
    night: 'bg-[#141414] border-[#262626] text-[#E0E0E0]'
  }[readerTheme];

  const headerThemeClasses = {
    light: 'bg-white/95 border-[#E5E5E5] text-black',
    sepia: 'bg-[#FAF3E6]/95 border-[#E5DBC5] text-[#2B1B0E]',
    night: 'bg-[#141414]/95 border-[#262626] text-white'
  }[readerTheme];

  return (
    <div
      ref={containerRef}
      className={`fixed inset-0 z-50 flex flex-col ${themeClasses} transition-colors select-none`}
    >
      {/* Top Header - Squeezing/overlap completely eliminated */}
      <header className={`h-14 border-b ${headerThemeClasses} backdrop-blur-md px-3 flex items-center justify-between z-20 flex-shrink-0`}>
        {/* Left Side: Back & Title */}
        <div className="flex items-center space-x-2 min-w-0 flex-1 mr-2">
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 touch-target flex-shrink-0"
            title="Back to library"
          >
            <ArrowLeft size={20} />
          </button>

          <div className="min-w-0 flex-1">
            <h2 className="text-xs font-bold truncate text-black dark:text-white">{material.title}</h2>
            <div className="text-[10px] opacity-60 uppercase tracking-wider font-semibold truncate">
              {isDOCX ? 'Word Document' : isPPT ? 'PowerPoint' : 'PDF'} • {currentPage}/{totalPages}
            </div>
          </div>
        </div>

        {/* Right Side: Essential Actions with zero crowding */}
        <div className="flex items-center space-x-1 flex-shrink-0">
          {/* Lock Reading Mode (Requested by user) */}
          <button
            onClick={() => {
              const next = !isReadingLocked;
              setIsReadingLocked(next);
              if (onShowSnackbar) {
                onShowSnackbar(next ? '🔒 Reading Mode Locked: touches & accidental swipes blocked' : '🔓 Reading Mode Unlocked');
              }
            }}
            className={`p-2 rounded-xl transition-all flex items-center justify-center ${
              isReadingLocked
                ? 'bg-amber-500 text-white font-bold ring-2 ring-amber-400'
                : 'hover:bg-black/5 dark:hover:bg-white/10 opacity-75 hover:opacity-100'
            }`}
            title={isReadingLocked ? 'Reading is locked (Tap to unlock)' : 'Lock reading (Prevent accidental moves)'}
          >
            {isReadingLocked ? <Lock size={17} /> : <Unlock size={17} />}
          </button>

          {/* Read Aloud Text-to-Speech Toggle */}
          <button
            onClick={handleToggleTTS}
            className={`p-2 rounded-xl transition-all ${
              isSpeaking
                ? 'bg-blue-600 text-white animate-pulse'
                : 'hover:bg-black/5 dark:hover:bg-white/10 opacity-75 hover:opacity-100'
            }`}
            title={isSpeaking ? 'Stop Read Aloud' : 'Read Page Aloud (TTS)'}
          >
            {isSpeaking ? <Square size={16} /> : <Volume2 size={17} />}
          </button>

          {/* Bookmark Toggle */}
          <button
            onClick={toggleBookmark}
            className={`p-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 transition-colors ${
              isBookmarked ? 'text-amber-500' : 'opacity-75'
            }`}
            title={isBookmarked ? 'Bookmarked' : 'Add Bookmark'}
          >
            {isBookmarked ? <BookmarkCheck size={18} /> : <Bookmark size={18} />}
          </button>

          {/* Search Button */}
          <button
            onClick={() => setShowSearchModal(true)}
            className="p-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 opacity-75 hover:opacity-100 transition-colors"
            title="Search in document"
          >
            <Search size={17} />
          </button>

          {/* More Tools Menu Button */}
          <button
            onClick={() => setShowToolsDrawer(true)}
            className="p-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 opacity-75 hover:opacity-100 transition-colors"
            title="Reader Tools & Themes"
          >
            <SlidersHorizontal size={17} />
          </button>
        </div>
      </header>

      {/* Main Viewport Area with Zero Cut-Off Aspect Auto-Fit */}
      <div
        ref={viewportRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`flex-1 relative overflow-auto flex items-center justify-center p-2 sm:p-4 select-none ${
          isReadingLocked
            ? 'cursor-default'
            : isPanning
            ? 'cursor-grabbing touch-none'
            : 'cursor-grab touch-pan-x touch-pan-y'
        }`}
      >
        {/* Floating Lock Mode Active Banner */}
        {isReadingLocked && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center space-x-1.5 px-3 py-1.5 rounded-full bg-amber-500 text-white text-xs font-bold shadow-lg backdrop-blur-sm animate-fade-in pointer-events-none">
            <Lock size={13} />
            <span>Screen Locked • Tap lock to unlock</span>
          </div>
        )}

        {/* Floating Recenter Pill when panned */}
        {!isReadingLocked && isViewModified && (
          <button
            onClick={resetPanAndZoom}
            className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center space-x-1 px-3 py-1.5 rounded-full bg-black/80 text-white dark:bg-white/90 dark:text-black text-xs font-bold shadow-lg backdrop-blur-sm transition-transform active:scale-95"
            title="Recenter view"
          >
            <RotateCcw size={13} />
            <span>Recenter View</span>
          </button>
        )}

        {isLoading ? (
          <div className="flex flex-col items-center justify-center space-y-3">
            <div className="w-8 h-8 border-2 border-black dark:border-white border-t-transparent rounded-full animate-spin" />
            <div className="text-xs font-semibold">Opening document...</div>
          </div>
        ) : errorMsg ? (
          <div className="text-center p-6 bg-white dark:bg-[#1A1A1A] rounded-2xl border border-red-200 dark:border-red-900 max-w-sm">
            <div className="text-sm font-bold text-red-500 mb-2">Could not render file</div>
            <div className="text-xs text-[#6B6B6B] dark:text-[#9A9A9A] mb-4">{errorMsg}</div>
            <button
              onClick={handleDownload}
              className="px-4 py-2 bg-black text-white dark:bg-white dark:text-black rounded-lg text-xs font-bold"
            >
              Download file to open externally
            </button>
          </div>
        ) : isDOCX ? (
          /* ================= RESPONSIVE WORD DOCUMENT (.DOCX) VIEW ================= */
          <div
            style={{
              transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${scale})`,
              transformOrigin: 'center center',
              transition: isPanning ? 'none' : 'transform 0.1s ease-out',
              fontSize: `${fontScale}%`,
              fontFamily: fontSerif ? 'Georgia, Cambria, serif' : 'inherit'
            }}
            className={`w-full max-w-full sm:max-w-3xl rounded-2xl shadow-xl border p-4 sm:p-7 min-h-[360px] flex flex-col justify-between ${cardThemeClasses} overflow-x-hidden`}
          >
            <div>
              {/* Header meta */}
              <div className="flex items-center justify-between mb-3 border-b pb-2.5 opacity-75">
                <span className="text-[11px] font-bold uppercase tracking-wider">
                  Page {currentPage} of {totalPages}
                </span>
                {isBookmarked && (
                  <span className="text-xs text-amber-500 flex items-center space-x-1 font-semibold">
                    <BookmarkCheck size={14} />
                    <span>Bookmarked</span>
                  </span>
                )}
              </div>

              {/* Render DOCX Page Blocks with zero cut-off wrapping */}
              {currentDocxPage?.elements && currentDocxPage.elements.length > 0 ? (
                <div className="space-y-3 leading-relaxed break-words">
                  {currentDocxPage.elements.map((block, bIdx) => {
                    const blockTextContent = block.runs ? (
                      block.runs.map((run, rIdx) => (
                        <span
                          key={rIdx}
                          className={`${run.isBold ? 'font-bold ' : ''}${run.isItalic ? 'italic ' : ''}${run.isUnderline ? 'underline ' : ''}`}
                        >
                          {run.text}
                        </span>
                      ))
                    ) : (
                      block.text
                    );

                    if (block.type === 'heading') {
                      const level = block.headingLevel || 1;
                      const TagName = level === 1 ? 'h1' : level === 2 ? 'h2' : 'h3';
                      const sizeClass =
                        level === 1
                          ? 'text-lg sm:text-2xl font-bold mt-3 mb-2 tracking-tight'
                          : level === 2
                          ? 'text-base sm:text-xl font-bold mt-2.5 mb-1.5'
                          : 'text-sm sm:text-base font-bold mt-2 mb-1';
                      return (
                        <TagName key={bIdx} className={sizeClass}>
                          {blockTextContent}
                        </TagName>
                      );
                    }

                    if (block.isList || block.type === 'list') {
                      return (
                        <div key={bIdx} className="flex items-start space-x-2 my-1 pl-1 sm:pl-2">
                          <span className="font-bold">•</span>
                          <span className="flex-1">{blockTextContent}</span>
                        </div>
                      );
                    }

                    if (block.type === 'table') {
                      return (
                        <div key={bIdx} className="my-3 overflow-x-auto w-full border rounded-xl">
                          <table className="w-full text-xs divide-y">
                            <tbody>
                              {block.rows.map((row, rIdx) => (
                                <tr key={rIdx} className={rIdx === 0 ? 'bg-black/5 dark:bg-white/5 font-bold' : ''}>
                                  {row.map((cell, cIdx) => (
                                    <td key={cIdx} className="p-2 border-r last:border-none whitespace-normal">
                                      {cell}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      );
                    }

                    if (block.type === 'image' || (block.images && block.images.length > 0)) {
                      const imgs = block.images || [{ src: block.src, name: block.name }];
                      return (
                        <div key={bIdx} className="my-3 space-y-2">
                          {imgs.map((img, imgIdx) => (
                            <div key={imgIdx} className="flex flex-col items-center">
                              <img
                                src={img.src}
                                alt={img.name || 'Word Document Figure'}
                                className="max-h-72 w-auto max-w-full rounded-lg object-contain cursor-zoom-in hover:opacity-95 shadow-xs"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setFocusedImage(img.src);
                                }}
                              />
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setFocusedImage(img.src);
                                }}
                                className="mt-1 text-[10px] uppercase font-bold flex items-center space-x-1 opacity-70 hover:opacity-100"
                              >
                                <Eye size={12} />
                                <span>Expand Figure</span>
                              </button>
                            </div>
                          ))}
                        </div>
                      );
                    }

                    return (
                      <p key={bIdx} className="text-xs sm:text-sm leading-relaxed my-1.5 break-words">
                        {blockTextContent}
                      </p>
                    );
                  })}
                </div>
              ) : (
                <div className="text-sm opacity-60 italic py-12 text-center">
                  Page content empty or end of document
                </div>
              )}
            </div>

            {/* Word Document Footer Indicator */}
            <div className="mt-5 pt-3 border-t text-[11px] opacity-60 flex items-center justify-between">
              <span className="truncate max-w-[200px]">{material.fileName}</span>
              <span>Page {currentPage} of {totalPages}</span>
            </div>
          </div>
        ) : isPPT ? (
          /* ================= RESPONSIVE POWERPOINT VIEW ================= */
          <div
            style={{
              transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${scale})`,
              transformOrigin: 'center center',
              transition: isPanning ? 'none' : 'transform 0.1s ease-out',
              fontSize: `${fontScale}%`,
              fontFamily: fontSerif ? 'Georgia, Cambria, serif' : 'inherit'
            }}
            className={`w-full max-w-full sm:max-w-2xl rounded-2xl shadow-xl border p-4 sm:p-6 min-h-[340px] flex flex-col justify-between ${cardThemeClasses} overflow-x-hidden`}
          >
            <div>
              {/* Slide Meta Bar */}
              <div className="flex items-center justify-between mb-3 border-b pb-2.5 opacity-75">
                <span className="text-[11px] font-bold uppercase tracking-wider">
                  Slide {currentPage} of {totalPages}
                </span>
                {isBookmarked && (
                  <span className="text-xs text-amber-500 flex items-center space-x-1 font-semibold">
                    <BookmarkCheck size={14} />
                    <span>Bookmarked</span>
                  </span>
                )}
              </div>

              {/* Slide Title */}
              <h1 className="text-lg sm:text-2xl font-bold tracking-tight mb-3 leading-snug break-words">
                {currentSlide?.title || `Slide ${currentPage}`}
              </h1>

              {/* Slide Embedded Images */}
              {currentSlide?.images && currentSlide.images.length > 0 && (
                <div className="my-3 space-y-3">
                  {currentSlide.images.map((img, imgIdx) => (
                    <div
                      key={imgIdx}
                      className="group relative border rounded-xl p-2 flex flex-col items-center overflow-hidden shadow-xs"
                    >
                      <img
                        src={img.src}
                        alt={img.name || `Slide ${currentPage} Figure`}
                        className="max-h-64 sm:max-h-72 w-auto max-w-full rounded-lg object-contain cursor-zoom-in group-hover:opacity-95 transition-all"
                        onClick={(e) => {
                          e.stopPropagation();
                          setFocusedImage(img.src);
                        }}
                      />
                      <div className="flex items-center justify-between w-full pt-1.5 px-1 text-[11px] opacity-75">
                        <span className="truncate max-w-[180px] italic">{img.name || 'Slide Diagram'}</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setFocusedImage(img.src);
                          }}
                          className="flex items-center space-x-1 font-semibold text-[10px] uppercase hover:underline"
                        >
                          <Eye size={12} />
                          <span>Tap to Expand</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Slide Bullets */}
              {currentSlide?.bullets && currentSlide.bullets.length > 0 ? (
                <ul className="space-y-2 my-2.5">
                  {currentSlide.bullets.map((bullet, idx) => (
                    <li key={idx} className="text-xs sm:text-sm leading-relaxed flex items-start space-x-2 break-words">
                      <span className="font-bold mr-1">•</span>
                      <span className="flex-1">{bullet}</span>
                    </li>
                  ))}
                </ul>
              ) : !currentSlide?.images?.length ? (
                <div className="text-sm opacity-60 italic py-6 text-center">
                  Presentation Slide Content
                </div>
              ) : null}

              {/* Slide Tables */}
              {currentSlide?.tables && currentSlide.tables.length > 0 && (
                <div className="my-3 overflow-x-auto w-full border rounded-xl">
                  {currentSlide.tables.map((table, tIdx) => (
                    <table key={tIdx} className="w-full text-xs divide-y">
                      <tbody>
                        {table.map((row, rIdx) => (
                          <tr key={rIdx} className={rIdx === 0 ? 'bg-black/5 dark:bg-white/5 font-bold' : ''}>
                            {row.map((cell, cIdx) => (
                              <td key={cIdx} className="p-2 border-r last:border-none whitespace-normal">
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ))}
                </div>
              )}
            </div>

            {/* Slide speaker notes */}
            {currentSlide?.notes && (
              <div className="mt-4 pt-2.5 border-t text-xs opacity-80 p-2.5 rounded-xl bg-black/5 dark:bg-white/5">
                <span className="font-bold mr-1">Speaker Notes:</span>
                {currentSlide.notes}
              </div>
            )}
          </div>
        ) : (
          /* ================= RESPONSIVE PDF CANVAS VIEW (AUTO-FIT RATIO) ================= */
          <div
            style={{
              transform: `translate3d(${pan.x}px, ${pan.y}px, 0)`,
              transition: isPanning ? 'none' : 'transform 0.1s ease-out'
            }}
            className={`shadow-2xl rounded-lg overflow-hidden transition-all max-w-full ${
              readerTheme === 'night' ? 'filter invert hue-rotate-180 brightness-90' : readerTheme === 'sepia' ? 'filter sepia-[0.35]' : ''
            }`}
          >
            <canvas ref={canvasRef} className="block pointer-events-none max-w-full h-auto" />
          </div>
        )}
      </div>

      {/* Tools & Settings Drawer (Bottom Sheet) */}
      {showToolsDrawer && (
        <div
          className="fixed inset-0 z-60 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowToolsDrawer(false)}
        >
          <div
            className={`w-full max-w-lg rounded-t-3xl sm:rounded-3xl border p-5 shadow-2xl ${cardThemeClasses} max-h-[85vh] overflow-y-auto`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b mb-4">
              <span className="text-sm font-bold uppercase tracking-wider">Reader Tools &amp; Display</span>
              <button
                onClick={() => setShowToolsDrawer(false)}
                className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>

            {/* Section 1: Themes */}
            <div className="mb-4">
              <div className="text-[11px] font-bold uppercase tracking-wider mb-2 opacity-60">
                Reading Theme
              </div>
              <div className="grid grid-cols-3 gap-2">
                <button
                  onClick={() => changeTheme('light')}
                  className={`py-2 px-1 text-xs font-bold rounded-xl border text-center transition-all ${
                    readerTheme === 'light' ? 'border-black bg-black/5 ring-1 ring-black' : 'border-gray-200'
                  }`}
                >
                  ⚪ Light Paper
                </button>
                <button
                  onClick={() => changeTheme('sepia')}
                  className={`py-2 px-1 text-xs font-bold rounded-xl border text-center transition-all bg-[#FAF3E6] text-[#2B1B0E] ${
                    readerTheme === 'sepia' ? 'border-[#8B5A2B] ring-1 ring-[#8B5A2B]' : 'border-[#E5DBC5]'
                  }`}
                >
                  📜 Warm Sepia
                </button>
                <button
                  onClick={() => changeTheme('night')}
                  className={`py-2 px-1 text-xs font-bold rounded-xl border text-center transition-all bg-[#141414] text-white ${
                    readerTheme === 'night' ? 'border-white ring-1 ring-white' : 'border-[#333]'
                  }`}
                >
                  🌙 OLED Night
                </button>
              </div>
            </div>

            {/* Section 2: Ratio & Orientation */}
            <div className="mb-4 pt-3 border-t">
              <div className="text-[11px] font-bold uppercase tracking-wider mb-2 opacity-60">
                Screen Fit &amp; Orientation
              </div>
              <div className="grid grid-cols-3 gap-2">
                <button
                  onClick={() => {
                    setFitMode('fitWidth');
                    if (onShowSnackbar) onShowSnackbar('Fit to Width');
                  }}
                  className={`py-2 text-xs font-bold rounded-xl border ${
                    fitMode === 'fitWidth' ? 'border-black dark:border-white bg-black/5 dark:bg-white/10' : 'border-gray-200 dark:border-gray-800'
                  }`}
                >
                  Fit Width
                </button>
                <button
                  onClick={() => {
                    setFitMode('fitPage');
                    if (onShowSnackbar) onShowSnackbar('Fit Whole Page');
                  }}
                  className={`py-2 text-xs font-bold rounded-xl border ${
                    fitMode === 'fitPage' ? 'border-black dark:border-white bg-black/5 dark:bg-white/10' : 'border-gray-200 dark:border-gray-800'
                  }`}
                >
                  Fit Page
                </button>
                <button
                  onClick={() => {
                    setPageRotation((r) => (r + 90) % 360);
                    if (onShowSnackbar) onShowSnackbar('Rotated 90°');
                  }}
                  className="py-2 text-xs font-bold rounded-xl border border-gray-200 dark:border-gray-800 flex items-center justify-center space-x-1"
                >
                  <RotateCw size={14} />
                  <span>Rotate 90°</span>
                </button>
              </div>
            </div>

            {/* Section 3: Font Scaling (Word/PPT) */}
            {(isDOCX || isPPT) && (
              <div className="mb-4 pt-3 border-t">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider opacity-60">Text Size</span>
                  <span className="text-xs font-bold">{fontScale}%</span>
                </div>
                <div className="flex items-center space-x-2">
                  <button
                    onClick={() => setFontScale((s) => Math.max(80, s - 10))}
                    className="flex-1 py-1.5 rounded-xl border text-xs font-bold"
                  >
                    A- Smaller
                  </button>
                  <button
                    onClick={() => setFontScale(100)}
                    className="px-3 py-1.5 rounded-xl border text-xs font-semibold"
                  >
                    100%
                  </button>
                  <button
                    onClick={() => setFontScale((s) => Math.min(160, s + 10))}
                    className="flex-1 py-1.5 rounded-xl border text-xs font-bold"
                  >
                    A+ Larger
                  </button>
                </div>
              </div>
            )}

            {/* Section 3.5: Read Aloud (TTS) Speed & Auto-Advance */}
            <div className="mb-4 pt-3 border-t space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider opacity-60">
                  Read Aloud Speed
                </span>
                <span className="text-xs font-bold">{ttsRate}x</span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {[0.75, 1.0, 1.25, 1.5, 2.0].map((rate) => (
                  <button
                    key={rate}
                    onClick={() => {
                      setTtsRate(rate);
                      if (typeof localStorage !== 'undefined') {
                        localStorage.setItem('planner_tts_rate', String(rate));
                      }
                      if (isSpeaking) {
                        speakPage(currentPage, rate);
                      }
                    }}
                    className={`py-1.5 text-xs font-bold rounded-lg border ${
                      ttsRate === rate
                        ? 'border-black dark:border-white bg-black/5 dark:bg-white/10'
                        : 'border-gray-200 dark:border-gray-800'
                    }`}
                  >
                    {rate}x
                  </button>
                ))}
              </div>
              <label className="flex items-center justify-between text-xs font-semibold pt-1 cursor-pointer">
                <span>Auto-advance to next page</span>
                <input
                  type="checkbox"
                  checked={autoAdvanceTTS}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setAutoAdvanceTTS(checked);
                    if (typeof localStorage !== 'undefined') {
                      localStorage.setItem('planner_tts_auto_advance', String(checked));
                    }
                  }}
                  className="w-4 h-4 accent-black dark:accent-white"
                />
              </label>
            </div>

            {/* Section 4: Quick Jump & Utility actions */}
            <div className="pt-3 border-t grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-bold">
              <button
                onClick={() => {
                  setShowToolsDrawer(false);
                  setShowThumbnails(true);
                }}
                className="p-2.5 rounded-xl border flex flex-col items-center justify-center space-y-1 hover:bg-black/5 dark:hover:bg-white/5"
              >
                <Grid size={18} />
                <span>Page Grid</span>
              </button>

              <button
                onClick={() => {
                  setShowToolsDrawer(false);
                  setShowNotesDrawer(true);
                }}
                className="p-2.5 rounded-xl border flex flex-col items-center justify-center space-y-1 hover:bg-black/5 dark:hover:bg-white/5 relative"
              >
                <Edit3 size={18} />
                <span>Study Notes</span>
                {hasNote && <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-blue-500 rounded-full" />}
              </button>

              <button
                onClick={toggleFullscreen}
                className="p-2.5 rounded-xl border flex flex-col items-center justify-center space-y-1 hover:bg-black/5 dark:hover:bg-white/5"
              >
                {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
                <span>{isFullscreen ? 'Exit Full' : 'Fullscreen'}</span>
              </button>

              <button
                onClick={handleDownload}
                className="p-2.5 rounded-xl border flex flex-col items-center justify-center space-y-1 hover:bg-black/5 dark:hover:bg-white/5"
              >
                <Download size={18} />
                <span>Download</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Image Inspector Modal */}
      {focusedImage && (
        <div
          className="fixed inset-0 z-70 bg-black/95 flex flex-col items-center justify-center p-4 backdrop-blur-md"
          onClick={() => setFocusedImage(null)}
        >
          <div className="absolute top-4 right-4 z-80">
            <button
              onClick={() => setFocusedImage(null)}
              className="p-2 rounded-full bg-white/20 text-white hover:bg-white/30"
              title="Close Image View"
            >
              <X size={22} />
            </button>
          </div>
          <div className="max-w-4xl max-h-[85vh] flex items-center justify-center p-2" onClick={(e) => e.stopPropagation()}>
            <img
              src={focusedImage}
              alt="Enlarged Diagram"
              className="max-w-full max-h-[80vh] rounded-2xl object-contain shadow-2xl"
            />
          </div>
          <div className="text-white text-xs mt-3 opacity-75">Tap anywhere to return to reader</div>
        </div>
      )}

      {/* In-Document Search Dialog */}
      {showSearchModal && (
        <div
          className="fixed inset-0 z-60 bg-black/60 backdrop-blur-xs flex items-start justify-center pt-16 px-4"
          onClick={() => setShowSearchModal(false)}
        >
          <div
            className={`w-full max-w-md rounded-2xl border p-4 shadow-2xl ${cardThemeClasses}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3 pb-2 border-b">
              <span className="text-xs font-bold uppercase tracking-wider">Search in Document</span>
              <button onClick={() => setShowSearchModal(false)} className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10">
                <X size={16} />
              </button>
            </div>
            <div className="relative mb-3">
              <Search className="absolute left-3 top-2.5 opacity-50" size={15} />
              <input
                type="text"
                autoFocus
                placeholder="Search text, formulas, topics..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-transparent border rounded-xl pl-9 pr-3 py-2 text-xs outline-none focus:ring-1 focus:ring-black dark:focus:ring-white"
              />
            </div>

            {searchQuery.trim() && (
              <div className="text-[11px] opacity-60 mb-2 font-semibold">
                {searchResults.length} match{searchResults.length === 1 ? '' : 'es'} found
              </div>
            )}

            <div className="max-h-56 overflow-y-auto space-y-1">
              {searchResults.map((m, idx) => (
                <button
                  key={idx}
                  onClick={() => {
                    handlePageChange(m.page, true);
                    setShowSearchModal(false);
                  }}
                  className="w-full text-left p-2.5 rounded-lg border hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-between text-xs transition-colors"
                >
                  <span className="font-semibold truncate pr-2">{m.snippet}</span>
                  <span className="text-[10px] font-bold opacity-60 whitespace-nowrap">Page {m.page} →</span>
                </button>
              ))}
              {searchQuery.trim() && searchResults.length === 0 && (
                <div className="text-xs opacity-50 text-center py-4">No matching text found</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Thumbnails Drawer */}
      {showThumbnails && (
        <div className={`absolute top-14 left-0 bottom-16 w-64 border-r p-3 overflow-y-auto z-30 shadow-xl backdrop-blur-md ${headerThemeClasses}`}>
          <div className="flex items-center justify-between mb-3 pb-2 border-b">
            <span className="text-xs font-bold uppercase tracking-wider">Page Navigation</span>
            <button onClick={() => setShowThumbnails(false)} className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10">
              <X size={16} />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((num) => {
              const isCur = num === currentPage;
              const isBkm = bookmarks.includes(num);
              return (
                <button
                  key={num}
                  onClick={() => {
                    handlePageChange(num, true);
                    setShowThumbnails(false);
                  }}
                  className={`p-3 rounded-xl border text-center transition-all ${
                    isCur
                      ? 'border-black dark:border-white bg-black/10 dark:bg-white/20 font-bold'
                      : 'border-black/10 dark:border-white/10 hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <div className="text-xs">Page {num}</div>
                  {isBkm && <div className="text-[10px] text-amber-500 mt-1 font-semibold">★ Bookmark</div>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Notes Drawer */}
      {showNotesDrawer && (
        <div className={`absolute top-14 right-0 bottom-16 w-80 border-l p-4 flex flex-col z-30 shadow-xl backdrop-blur-md ${headerThemeClasses}`}>
          <div className="flex items-center justify-between mb-3 pb-2 border-b">
            <div className="text-xs font-bold">Notes for Page {currentPage}</div>
            <button onClick={() => setShowNotesDrawer(false)} className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10">
              <X size={16} />
            </button>
          </div>
          <textarea
            value={currentNoteText}
            onChange={(e) => setCurrentNoteText(e.target.value)}
            placeholder="Type study notes, formulas, or reminders for this page..."
            className="flex-1 w-full bg-transparent border rounded-xl p-3 text-xs leading-relaxed outline-none resize-none focus:ring-1 focus:ring-black dark:focus:ring-white"
          />
          <div className="mt-3 flex justify-end space-x-2">
            <button
              onClick={() => setShowNotesDrawer(false)}
              className="px-3 py-1.5 rounded-lg border text-xs font-medium"
            >
              Cancel
            </button>
            <button
              onClick={handleSaveNote}
              className="px-4 py-1.5 bg-black text-white dark:bg-white dark:text-black rounded-lg text-xs font-bold"
            >
              Save Note
            </button>
          </div>
        </div>
      )}

      {/* Modern Bottom Scrubber with Zoom Controls - Never overlaps with top header */}
      <footer className={`h-16 border-t ${headerThemeClasses} backdrop-blur-md px-3 sm:px-4 flex items-center justify-between z-20 flex-shrink-0`}>
        {/* Previous page */}
        <button
          onClick={() => handlePageChange(currentPage - 1)}
          disabled={currentPage <= 1 || isReadingLocked}
          className="flex items-center space-x-1 px-2.5 sm:px-3 py-2 rounded-xl border disabled:opacity-30 touch-target font-medium text-xs hover:bg-black/5 dark:hover:bg-white/5 flex-shrink-0"
        >
          <ChevronLeft size={18} />
          <span className="hidden sm:inline">Prev</span>
        </button>

        {/* Center: Interactive Scrubber Slider */}
        <div className="flex-1 max-w-xs sm:max-w-sm mx-2 sm:mx-3 flex items-center space-x-2">
          <input
            type="range"
            min={1}
            max={totalPages}
            disabled={isReadingLocked}
            value={currentPage}
            onChange={(e) => handlePageChange(parseInt(e.target.value, 10))}
            className="flex-1 accent-black dark:accent-white cursor-pointer h-1.5 bg-black/10 dark:bg-white/20 rounded-lg disabled:opacity-40"
          />
          <div className="flex items-center space-x-1 text-xs font-bold whitespace-nowrap">
            <span>{currentPage}</span>
            <span className="opacity-50">/</span>
            <span className="opacity-70">{totalPages}</span>
          </div>
        </div>

        {/* Right: Zoom controls & Next Button */}
        <div className="flex items-center space-x-1 flex-shrink-0">
          <button
            onClick={() => {
              setFitMode('custom');
              setScale((s) => Math.max(0.4, parseFloat((s - 0.15).toFixed(2))));
            }}
            disabled={isReadingLocked}
            className="p-1.5 rounded-lg border hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-30"
            title="Zoom Out"
          >
            <ZoomOut size={15} />
          </button>

          <button
            onClick={() => {
              setFitMode('custom');
              setScale((s) => Math.min(3.0, parseFloat((s + 0.15).toFixed(2))));
            }}
            disabled={isReadingLocked}
            className="p-1.5 rounded-lg border hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-30"
            title="Zoom In"
          >
            <ZoomIn size={15} />
          </button>

          <button
            onClick={() => handlePageChange(currentPage + 1)}
            disabled={currentPage >= totalPages || isReadingLocked}
            className="flex items-center space-x-1 px-2.5 sm:px-3 py-2 rounded-xl bg-black text-white dark:bg-white dark:text-black disabled:opacity-30 touch-target font-bold text-xs"
          >
            <span className="hidden sm:inline">Next</span>
            <ChevronRight size={18} />
          </button>
        </div>
      </footer>
    </div>
  );
}