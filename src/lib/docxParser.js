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

/**
 * Parses a Word (.docx) document completely offline using JSZip.
 * Extracts: Headings, paragraphs, bold/italic/underline, lists, tables, and embedded images.
 * Splits into readable page sections (~320 words or explicit page breaks) so page-resume works.
 */
export async function parseDOCX(arrayBuffer) {
  try {
    const zip = await JSZip.loadAsync(arrayBuffer);

    // 1. Extract all media files in word/media/* as base64 Data URLs
    const mediaMap = new Map();
    const mediaFileEntries = [];

    zip.forEach((relativePath, file) => {
      if (relativePath.toLowerCase().startsWith('word/media/') && !file.dir) {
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

        mediaMap.set(entry.path.toLowerCase(), { src: dataUrl, name: fileName });
        mediaMap.set(entry.path.replace(/^word\//i, '').toLowerCase(), { src: dataUrl, name: fileName });
        mediaMap.set(`../media/${fileName}`.toLowerCase(), { src: dataUrl, name: fileName });
        mediaMap.set(fileName.toLowerCase(), { src: dataUrl, name: fileName });
      } catch (mediaErr) {
        console.warn('Failed to parse docx media:', entry.path, mediaErr);
      }
    }

    // 2. Read relationships in word/_rels/document.xml.rels
    const relsFile = zip.file('word/_rels/document.xml.rels');
    const relsMap = new Map();

    if (relsFile) {
      try {
        const relsXmlStr = await relsFile.async('string');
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
      } catch (relsErr) {
        console.warn('Failed to parse docx rels:', relsErr);
      }
    }

    // 3. Read main document body in word/document.xml
    const docFile = zip.file('word/document.xml');
    if (!docFile) {
      return {
        success: false,
        error: 'word/document.xml not found in file package. Please check if this is a valid .docx file.'
      };
    }

    const docXmlStr = await docFile.async('string');
    const hasDOMParser = typeof DOMParser !== 'undefined';

    const elements = []; // Array of { type: 'heading' | 'p' | 'table' | 'image' | 'pagebreak', ... }

    if (hasDOMParser) {
      const parser = new DOMParser();
      const xmlDoc = parser.parseFromString(docXmlStr, 'application/xml');
      const body = xmlDoc.getElementsByTagName('w:body')[0];

      if (body) {
        const children = body.childNodes;
        for (let i = 0; i < children.length; i++) {
          const node = children[i];
          const nodeName = node.nodeName;

          if (nodeName === 'w:p') {
            const parsedP = parseDOMParagraph(node, relsMap, mediaMap);
            if (parsedP) elements.push(parsedP);
          } else if (nodeName === 'w:tbl') {
            const parsedTbl = parseDOMTable(node);
            if (parsedTbl) elements.push(parsedTbl);
          }
        }
      }
    } else {
      // Robust Regex-based parser for non-browser/worker environments
      const blockRegex = /<(w:p|w:tbl)[\s>][\s\S]*?<\/\1>/gi;
      let blockMatch;

      while ((blockMatch = blockRegex.exec(docXmlStr)) !== null) {
        const tag = blockMatch[1];
        const blockXml = blockMatch[0];

        if (tag === 'w:p') {
          if (/<w:br[^>]+w:type="page"/i.test(blockXml)) {
            elements.push({ type: 'pagebreak' });
            continue;
          }

          const isHeading = /<w:pStyle[^>]+w:val="(Title|Heading\s*1)"/i.test(blockXml);
          const isHeading2 = /<w:pStyle[^>]+w:val="(Subtitle|Heading\s*2)"/i.test(blockXml);
          const isList = /<w:numPr>/i.test(blockXml);

          const runs = [];
          const rRegex = /<w:r[\s>][\s\S]*?<\/w:r>/gi;
          let rMatch;

          while ((rMatch = rRegex.exec(blockXml)) !== null) {
            const rXml = rMatch[0];
            const isBold = /<w:b(\/|>|\s)/i.test(rXml);
            const isItalic = /<w:i(\/|>|\s)/i.test(rXml);
            const isUnderline = /<w:u(\/|>|\s)/i.test(rXml);

            let tText = '';
            const tRegex = /<w:t[\s>](.*?)<\/w:t>/gi;
            let tMatch;
            while ((tMatch = tRegex.exec(rXml)) !== null) {
              tText += tMatch[1];
            }

            if (tText) {
              runs.push({
                text: decodeXml(tText),
                bold: isBold,
                italic: isItalic,
                underline: isUnderline
              });
            }
          }

          if (runs.length > 0) {
            elements.push({
              type: isHeading ? 'heading' : isHeading2 ? 'heading' : 'p',
              headingLevel: isHeading ? 1 : isHeading2 ? 2 : undefined,
              isList,
              runs
            });
          }
        } else if (tag === 'w:tbl') {
          const rows = [];
          const trRegex = /<w:tr[\s>][\s\S]*?<\/w:tr>/gi;
          let trMatch;

          while ((trMatch = trRegex.exec(blockXml)) !== null) {
            const trXml = trMatch[0];
            const cells = [];
            const tcRegex = /<w:tc[\s>][\s\S]*?<\/w:tc>/gi;
            let tcMatch;

            while ((tcMatch = tcRegex.exec(trXml)) !== null) {
              const tcXml = tcMatch[0];
              let cellText = '';
              const tRegex = /<w:t[\s>](.*?)<\/w:t>/gi;
              let tMatch;
              while ((tMatch = tRegex.exec(tcXml)) !== null) {
                cellText += tMatch[1] + ' ';
              }
              cells.push(decodeXml(cellText).trim());
            }

            if (cells.length > 0) rows.push(cells);
          }

          if (rows.length > 0) {
            elements.push({ type: 'table', rows });
          }
        }
      }
    }

    // 4. Group elements into paginated reading pages (~320 words or explicit page break)
    const pages = paginateDocxElements(elements);

    return {
      success: true,
      pages,
      totalPages: Math.max(1, pages.length),
      totalWords: countWordsInElements(elements)
    };
  } catch (err) {
    console.error('Error parsing DOCX:', err);
    return {
      success: false,
      error: 'Failed to read Word document: ' + err.message
    };
  }
}

function parseDOMParagraph(pNode, relsMap, mediaMap) {
  // Check for explicit page break
  const brNodes = pNode.getElementsByTagName('w:br');
  for (let b = 0; b < brNodes.length; b++) {
    if (brNodes[b].getAttribute('w:type') === 'page') {
      return { type: 'pagebreak' };
    }
  }

  // Check for heading style
  let isHeading = false;
  let headingLevel = 1;
  const pStyle = pNode.getElementsByTagName('w:pStyle')[0];
  if (pStyle) {
    const val = pStyle.getAttribute('w:val') || '';
    if (/heading\s*1/i.test(val) || val === 'Title') {
      isHeading = true;
      headingLevel = 1;
    } else if (/heading\s*2/i.test(val) || val === 'Subtitle') {
      isHeading = true;
      headingLevel = 2;
    } else if (/heading\s*3/i.test(val)) {
      isHeading = true;
      headingLevel = 3;
    }
  }

  // Check for list item
  const isList = pNode.getElementsByTagName('w:numPr').length > 0;

  // Extract text runs and embedded images
  const runs = [];
  const images = [];

  const rNodes = pNode.getElementsByTagName('w:r');
  for (let r = 0; r < rNodes.length; r++) {
    const rNode = rNodes[r];

    const isBold = rNode.getElementsByTagName('w:b').length > 0;
    const isItalic = rNode.getElementsByTagName('w:i').length > 0;
    const isUnderline = rNode.getElementsByTagName('w:u').length > 0;

    const tNodes = rNode.getElementsByTagName('w:t');
    let runText = '';
    for (let t = 0; t < tNodes.length; t++) {
      runText += tNodes[t].textContent || '';
    }

    if (runText) {
      runs.push({
        text: runText,
        bold: isBold,
        italic: isItalic,
        underline: isUnderline
      });
    }

    // Check images inside run (<a:blip r:embed="..."/>)
    const blipNodes = rNode.getElementsByTagName('a:blip');
    for (let bl = 0; bl < blipNodes.length; bl++) {
      const rId = blipNodes[bl].getAttribute('r:embed') || blipNodes[bl].getAttribute('r:link');
      if (rId && relsMap.has(rId)) {
        const target = relsMap.get(rId).target.toLowerCase();
        const fileName = target.split('/').pop();
        const media = mediaMap.get(target) || mediaMap.get(fileName);
        if (media) images.push(media);
      }
    }
  }

  if (runs.length === 0 && images.length > 0) {
    return { type: 'image', images };
  }

  if (runs.length === 0 && images.length === 0) {
    return null;
  }

  return {
    type: isHeading ? 'heading' : 'p',
    headingLevel: isHeading ? headingLevel : undefined,
    isList,
    runs,
    images: images.length > 0 ? images : undefined
  };
}

function parseDOMTable(tblNode) {
  const rows = [];
  const trNodes = tblNode.getElementsByTagName('w:tr');

  for (let r = 0; r < trNodes.length; r++) {
    const cells = [];
    const tcNodes = trNodes[r].getElementsByTagName('w:tc');
    for (let c = 0; c < tcNodes.length; c++) {
      const pNodes = tcNodes[c].getElementsByTagName('w:p');
      let cellText = '';
      for (let p = 0; p < pNodes.length; p++) {
        const tNodes = pNodes[p].getElementsByTagName('w:t');
        for (let t = 0; t < tNodes.length; t++) {
          cellText += tNodes[t].textContent || '';
        }
        if (p < pNodes.length - 1) cellText += '\n';
      }
      cells.push(cellText.trim());
    }
    if (cells.length > 0) rows.push(cells);
  }

  return rows.length > 0 ? { type: 'table', rows } : null;
}

function getPageTitle(elements, pageNum) {
  for (const el of elements) {
    if (el.type === 'heading' && el.runs) {
      const headingText = el.runs.map((r) => r.text).join('').trim();
      if (headingText) return headingText;
    }
  }
  for (const el of elements) {
    if (el.runs) {
      const text = el.runs.map((r) => r.text).join('').trim();
      if (text) return text.slice(0, 40);
    }
  }
  return `Page ${pageNum}`;
}

function paginateDocxElements(elements, wordsPerPage = 320) {
  const pages = [];
  let currentPageElements = [];
  let currentWordCount = 0;

  for (const el of elements) {
    if (el.type === 'pagebreak') {
      if (currentPageElements.length > 0) {
        const pageNum = pages.length + 1;
        pages.push({
          pageNumber: pageNum,
          elements: currentPageElements,
          blocks: currentPageElements,
          title: getPageTitle(currentPageElements, pageNum)
        });
        currentPageElements = [];
        currentWordCount = 0;
      }
      continue;
    }

    let elWords = 0;
    if (el.runs) {
      for (const r of el.runs) {
        elWords += r.text.split(/\s+/).filter(Boolean).length;
      }
    } else if (el.rows) {
      elWords += 40;
    } else if (el.type === 'image') {
      elWords += 50;
    }

    if (currentWordCount + elWords > wordsPerPage && currentPageElements.length > 0) {
      const pageNum = pages.length + 1;
      pages.push({
        pageNumber: pageNum,
        elements: currentPageElements,
        blocks: currentPageElements,
        title: getPageTitle(currentPageElements, pageNum)
      });
      currentPageElements = [el];
      currentWordCount = elWords;
    } else {
      currentPageElements.push(el);
      currentWordCount += elWords;
    }
  }

  if (currentPageElements.length > 0) {
    const pageNum = pages.length + 1;
    pages.push({
      pageNumber: pageNum,
      elements: currentPageElements,
      blocks: currentPageElements,
      title: getPageTitle(currentPageElements, pageNum)
    });
  }

  if (pages.length === 0) {
    pages.push({
      pageNumber: 1,
      elements: [{ type: 'p', runs: [{ text: 'Document is empty.' }] }],
      blocks: [{ type: 'p', runs: [{ text: 'Document is empty.' }] }],
      title: 'Page 1'
    });
  }

  return pages;
}

function countWordsInElements(elements) {
  let count = 0;
  for (const el of elements) {
    if (el.runs) {
      for (const r of el.runs) {
        count += r.text.split(/\s+/).filter(Boolean).length;
      }
    }
  }
  return count;
}
