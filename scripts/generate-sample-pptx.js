import fs from 'fs';
import JSZip from 'jszip';
import sharp from 'sharp';

async function createSamplePPTX() {
  const zip = new JSZip();

  // Create a clean diagram image (Binary Search Tree diagram)
  const svgDiagram = `
    <svg width="400" height="200" xmlns="http://www.w3.org/2000/svg">
      <rect width="100%" height="100%" fill="#FAFAFA" rx="12"/>
      <!-- Edges -->
      <line x1="200" y1="45" x2="120" y2="105" stroke="#000000" stroke-width="2.5"/>
      <line x1="200" y1="45" x2="280" y2="105" stroke="#000000" stroke-width="2.5"/>
      <line x1="120" y1="105" x2="80" y2="165" stroke="#000000" stroke-width="2"/>
      <line x1="120" y1="105" x2="160" y2="165" stroke="#000000" stroke-width="2"/>
      <line x1="280" y1="105" x2="240" y2="165" stroke="#000000" stroke-width="2"/>
      <line x1="280" y1="105" x2="320" y2="165" stroke="#000000" stroke-width="2"/>

      <!-- Root Node 50 -->
      <circle cx="200" cy="45" r="22" fill="#000000"/>
      <text x="200" y="52" fill="#FFFFFF" font-family="sans-serif" font-size="14" font-weight="bold" text-anchor="middle">50</text>

      <!-- Level 1 Nodes: 30, 70 -->
      <circle cx="120" cy="105" r="20" fill="#262626"/>
      <text x="120" y="111" fill="#FFFFFF" font-family="sans-serif" font-size="13" font-weight="bold" text-anchor="middle">30</text>

      <circle cx="280" cy="105" r="20" fill="#262626"/>
      <text x="280" y="111" fill="#FFFFFF" font-family="sans-serif" font-size="13" font-weight="bold" text-anchor="middle">70</text>

      <!-- Level 2 Nodes: 20, 40, 60, 80 -->
      <circle cx="80" cy="165" r="16" fill="#4B4B4B"/>
      <text x="80" y="170" fill="#FFFFFF" font-family="sans-serif" font-size="11" font-weight="bold" text-anchor="middle">20</text>

      <circle cx="160" cy="165" r="16" fill="#4B4B4B"/>
      <text x="160" y="170" fill="#FFFFFF" font-family="sans-serif" font-size="11" font-weight="bold" text-anchor="middle">40</text>

      <circle cx="240" cy="165" r="16" fill="#4B4B4B"/>
      <text x="240" y="170" fill="#FFFFFF" font-family="sans-serif" font-size="11" font-weight="bold" text-anchor="middle">60</text>

      <circle cx="320" cy="165" r="16" fill="#4B4B4B"/>
      <text x="320" y="170" fill="#FFFFFF" font-family="sans-serif" font-size="11" font-weight="bold" text-anchor="middle">80</text>
    </svg>
  `;

  const pngImageBuffer = await sharp(Buffer.from(svgDiagram)).png().toBuffer();

  // Content Types
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  <Override PartName="/ppt/slides/slide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>
  <Override PartName="/ppt/slides/slide2.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>
  <Override PartName="/ppt/slides/slide3.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>
</Types>`);

  // Package Relationships
  zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
</Relationships>`);

  // Presentation Relationships
  zip.file('ppt/_rels/presentation.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide2.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide3.xml"/>
</Relationships>`);

  // Presentation
  zip.file('ppt/presentation.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"
                xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <p:sldIdLst>
    <p:sldId id="256" r:id="rId1"/>
    <p:sldId id="257" r:id="rId2"/>
    <p:sldId id="258" r:id="rId3"/>
  </p:sldIdLst>
</p:presentation>`);

  // Embedded Image
  zip.file('ppt/media/image1.png', pngImageBuffer);

  // Slide 1
  zip.file('ppt/slides/slide1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
       xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:sp>
        <p:txBody>
          <a:p><a:r><a:t>Data Structures &amp; Algorithms</a:t></a:r></a:p>
          <a:p><a:r><a:t>Lecture 4: Binary Trees &amp; BST Traversals</a:t></a:r></a:p>
          <a:p><a:r><a:t>Instructor: Prof. Anderson</a:t></a:r></a:p>
        </p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
</p:sld>`);

  // Slide 2 Relationships with Image!
  zip.file('ppt/slides/_rels/slide2.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdImg1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image1.png"/>
</Relationships>`);

  // Slide 2 Content referencing image
  zip.file('ppt/slides/slide2.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
       xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
       xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:sp>
        <p:txBody>
          <a:p><a:r><a:t>Binary Search Tree (BST) Properties</a:t></a:r></a:p>
          <a:p><a:r><a:t>• Left subtree contains keys strictly less than node's key</a:t></a:r></a:p>
          <a:p><a:r><a:t>• Right subtree contains keys strictly greater than node's key</a:t></a:r></a:p>
          <a:p><a:r><a:t>• Inorder traversal yields sorted ascending order</a:t></a:r></a:p>
          <a:p><a:r><a:t>• Average search complexity: O(log n), worst case: O(n)</a:t></a:r></a:p>
        </p:txBody>
      </p:sp>
      <p:pic>
        <p:blipFill>
          <a:blip r:embed="rIdImg1"/>
        </p:blipFill>
      </p:pic>
    </p:spTree>
  </p:cSld>
</p:sld>`);

  // Slide 3
  zip.file('ppt/slides/slide3.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
       xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:sp>
        <p:txBody>
          <a:p><a:r><a:t>Tree Traversals Comparison</a:t></a:r></a:p>
          <a:p><a:r><a:t>1. Inorder: Left -> Root -> Right</a:t></a:r></a:p>
          <a:p><a:r><a:t>2. Preorder: Root -> Left -> Right (Cloning / Serialization)</a:t></a:r></a:p>
          <a:p><a:r><a:t>3. Postorder: Left -> Right -> Root (Bottom-up deletion)</a:t></a:r></a:p>
          <a:p><a:r><a:t>Homework: Implement AVL rebalancing for next lab.</a:t></a:r></a:p>
        </p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
</p:sld>`);

  const buffer = await zip.generateAsync({ type: 'nodebuffer' });
  fs.writeFileSync('public/sample-lecture.pptx', buffer);
  console.log('Sample PPTX with embedded diagram created at public/sample-lecture.pptx');
}

createSamplePPTX();
