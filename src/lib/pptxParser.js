import JSZip from 'jszip';

// Helper to decode XML entities
function decodeXml(str) {
  if (!str) return '';
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

const MIME_TYPES = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  webp: 'image/webp',
  bmp: 'image/bmp'
};

export async function parsePPTX(arrayBuffer) {
  try {
    const zip = await JSZip.loadAsync(arrayBuffer);
    const slides = [];

    // 1. Extract all media files in ppt/media/* as base64 Data URLs
    const mediaMap = new Map();
    const mediaFileEntries = [];

    zip.forEach((relativePath, file) => {
      if (relativePath.toLowerCase().startsWith('ppt/media/') && !file.dir) {
        mediaFileEntries.push({ path: relativePath, file });
      }
    });

    for (const entry of mediaFileEntries) {
      try {
        const ext = entry.path.split('.').pop()?.toLowerCase() || 'png';
        const mime = MIME_TYPES[ext] || 'image/png';
        const base64 = await entry.file.async('base64');
        const dataUrl = `data:${mime};base64,${base64}`;
        const fileName = entry.path.split('/').pop();

        // Index by full path, relative path, and filename
        mediaMap.set(entry.path.toLowerCase(), { src: dataUrl, name: fileName });
        mediaMap.set(entry.path.replace(/^ppt\//i, '').toLowerCase(), { src: dataUrl, name: fileName });
        mediaMap.set(`../media/${fileName}`.toLowerCase(), { src: dataUrl, name: fileName });
        mediaMap.set(fileName.toLowerCase(), { src: dataUrl, name: fileName });
      } catch (mediaErr) {
        console.warn('Failed to parse media entry:', entry.path, mediaErr);
      }
    }

    // 2. Find all slide XML files: ppt/slides/slide{N}.xml
    const slideFiles = [];
    zip.forEach((relativePath) => {
      const match = relativePath.match(/^ppt\/slides\/slide(\d+)\.xml$/i);
      if (match) {
        slideFiles.push({
          path: relativePath,
          index: parseInt(match[1], 10)
        });
      }
    });

    // Sort slides in natural order: 1, 2, 3...
    slideFiles.sort((a, b) => a.index - b.index);

    if (slideFiles.length === 0) {
      return {
        success: false,
        error: 'No slide XML files found in presentation package.'
      };
    }

    const hasDOMParser = typeof DOMParser !== 'undefined';

    for (const slideMeta of slideFiles) {
      const slideIndex = slideMeta.index;
      const slideXmlStr = await zip.file(slideMeta.path).async('string');

      // 3. Read slide relationships (ppt/slides/_rels/slide{N}.xml.rels)
      const relsPath = `ppt/slides/_rels/slide${slideIndex}.xml.rels`;
      const relsFile = zip.file(relsPath);
      const relsMap = new Map();

      if (relsFile) {
        try {
          const relsXmlStr = await relsFile.async('string');
          if (hasDOMParser) {
            const parser = new DOMParser();
            const relsDoc = parser.parseFromString(relsXmlStr, 'application/xml');
            const relationships = relsDoc.getElementsByTagName('Relationship');
            for (let r = 0; r < relationships.length; r++) {
              const rId = relationships[r].getAttribute('Id');
              const target = relationships[r].getAttribute('Target');
              const type = relationships[r].getAttribute('Type') || '';
              if (rId && target) {
                relsMap.set(rId, { target, type });
              }
            }
          } else {
            const relRegex = /<Relationship\s+([^>]+)\/>/gi;
            let m;
            while ((m = relRegex.exec(relsXmlStr)) !== null) {
              const attrs = m[1];
              const idM = attrs.match(/Id="([^"]+)"/i);
              const targetM = attrs.match(/Target="([^"]+)"/i);
              const typeM = attrs.match(/Type="([^"]+)"/i);
              if (idM && targetM) {
                relsMap.set(idM[1], { target: targetM[1], type: typeM ? typeM[1] : '' });
              }
            }
          }
        } catch (relsErr) {
          console.warn('Failed to parse slide rels:', relsPath, relsErr);
        }
      }

      // 4. Extract slide text, titles, bullets, tables
      const textLines = [];
      let slideTitle = '';
      const tables = [];

      if (hasDOMParser) {
        const parser = new DOMParser();
        const xmlDoc = parser.parseFromString(slideXmlStr, 'application/xml');

        // Extract paragraphs and text runs
        const paragraphs = xmlDoc.getElementsByTagName('a:p');
        for (let pIdx = 0; pIdx < paragraphs.length; pIdx++) {
          const p = paragraphs[pIdx];
          const textRuns = p.getElementsByTagName('a:t');
          let pText = '';
          for (let tIdx = 0; tIdx < textRuns.length; tIdx++) {
            pText += textRuns[tIdx].textContent || '';
          }
          const trimmed = pText.trim();
          if (trimmed) {
            if (!slideTitle) {
              slideTitle = trimmed;
            } else {
              textLines.push(trimmed);
            }
          }
        }

        // Extract tables if present
        const tblNodes = xmlDoc.getElementsByTagName('a:tbl');
        for (let t = 0; t < tblNodes.length; t++) {
          const rows = [];
          const trNodes = tblNodes[t].getElementsByTagName('a:tr');
          for (let r = 0; r < trNodes.length; r++) {
            const cells = [];
            const tcNodes = trNodes[r].getElementsByTagName('a:tc');
            for (let c = 0; c < tcNodes.length; c++) {
              const cellRuns = tcNodes[c].getElementsByTagName('a:t');
              let cellText = '';
              for (let cr = 0; cr < cellRuns.length; cr++) {
                cellText += cellRuns[cr].textContent || '';
              }
              cells.push(cellText.trim());
            }
            if (cells.length > 0) rows.push(cells);
          }
          if (rows.length > 0) tables.push(rows);
        }
      } else {
        // Universal regex-based extractor
        const pRegex = /<a:p[\s>][\s\S]*?<\/a:p>/gi;
        const tRegex = /<a:t[\s>](.*?)<\/a:t>/gi;
        let pMatch;
        while ((pMatch = pRegex.exec(slideXmlStr)) !== null) {
          const pBlock = pMatch[0];
          let runMatch;
          let pText = '';
          while ((runMatch = tRegex.exec(pBlock)) !== null) {
            pText += runMatch[1];
          }
          const decoded = decodeXml(pText).trim();
          if (decoded) {
            if (!slideTitle) {
              slideTitle = decoded;
            } else {
              textLines.push(decoded);
            }
          }
        }
      }

      // 5. Extract all slide images
      const slideImages = [];
      const seenImageSrcs = new Set();

      // Check all image relationships for this slide
      for (const [rId, relData] of relsMap.entries()) {
        const isImageRel =
          relData.type.toLowerCase().includes('image') ||
          /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(relData.target);

        if (isImageRel) {
          const targetClean = relData.target.toLowerCase();
          const targetNormalized = targetClean.replace(/^\.\.\//, 'ppt/');
          const fileName = targetClean.split('/').pop();

          const media =
            mediaMap.get(targetClean) ||
            mediaMap.get(targetNormalized) ||
            mediaMap.get(fileName);

          if (media && !seenImageSrcs.has(media.src)) {
            seenImageSrcs.add(media.src);
            slideImages.push({
              id: rId,
              src: media.src,
              name: media.name
            });
          }
        }
      }

      // 6. Check for slide speaker notes if available
      let speakerNotes = '';
      const notesPath = `ppt/notesSlides/notesSlide${slideIndex}.xml`;
      const notesFile = zip.file(notesPath);
      if (notesFile) {
        try {
          const notesXmlStr = await notesFile.async('string');
          const nRegex = /<a:t[\s>](.*?)<\/a:t>/gi;
          let nMatch;
          const nTexts = [];
          while ((nMatch = nRegex.exec(notesXmlStr)) !== null) {
            const t = decodeXml(nMatch[1]).trim();
            if (t && !t.match(/^\d+$/)) nTexts.push(t);
          }
          speakerNotes = nTexts.join(' ');
        } catch {
          // Ignore notes parse error
        }
      }

      slides.push({
        slideNumber: slideIndex,
        title: slideTitle || `Slide ${slideIndex}`,
        bullets: textLines,
        images: slideImages,
        tables,
        notes: speakerNotes
      });
    }

    return {
      success: true,
      slides,
      totalSlides: slides.length
    };
  } catch (err) {
    console.error('Error parsing PPTX:', err);
    return {
      success: false,
      error: 'Failed to parse PowerPoint presentation: ' + err.message
    };
  }
}
