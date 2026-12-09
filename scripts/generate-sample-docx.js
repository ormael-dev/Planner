import fs from 'fs';
import JSZip from 'jszip';

async function createSampleDOCX() {
  const zip = new JSZip();

  // 1. Content Types
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`);

  // 2. Package Relationships
  zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`);

  // 3. Document Relationships
  zip.file('word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
</Relationships>`);

  // 4. Main Document Body
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <!-- Title -->
    <w:p>
      <w:pPr><w:pStyle w:val="Title"/></w:pPr>
      <w:r><w:rPr><w:b/><w:sz w:val="48"/></w:rPr><w:t>CS 301: Systems Programming — Course Syllabus</w:t></w:r>
    </w:p>

    <w:p>
      <w:r><w:rPr><w:i/></w:rPr><w:t>Department of Computer Science • Fall Semester 2026</w:t></w:r>
    </w:p>

    <!-- Heading 1 -->
    <w:p>
      <w:pPr><w:pStyle w:val="Heading1"/></w:pPr>
      <w:r><w:rPr><w:b/></w:rPr><w:t>1. Course Overview &amp; Learning Objectives</w:t></w:r>
    </w:p>

    <w:p>
      <w:r><w:t>Welcome to Systems Programming. This course covers low-level systems concepts, memory management, concurrent execution, process management, POSIX threads, and asynchronous network I/O.</w:t></w:r>
    </w:p>

    <w:p>
      <w:r><w:rPr><w:b/></w:rPr><w:t>By the end of this course, students will be able to:</w:t></w:r>
    </w:p>

    <w:p>
      <w:pPr><w:numPr><w:ilvl w:val="0"/></w:numPr></w:pPr>
      <w:r><w:t>• Master manual memory allocation, heap structures, and pointer arithmetic.</w:t></w:r>
    </w:p>
    <w:p>
      <w:pPr><w:numPr><w:ilvl w:val="0"/></w:numPr></w:pPr>
      <w:r><w:t>• Design thread-safe concurrent systems using mutexes, condition variables, and semaphores.</w:t></w:r>
    </w:p>
    <w:p>
      <w:pPr><w:numPr><w:ilvl w:val="0"/></w:numPr></w:pPr>
      <w:r><w:t>• Implement custom Unix shell processes with pipes, redirects, and signal handling.</w:t></w:r>
    </w:p>

    <!-- Page Break -->
    <w:p><w:r><w:br w:type="page"/></w:r></w:p>

    <!-- Heading 2: Grading Scheme -->
    <w:p>
      <w:pPr><w:pStyle w:val="Heading1"/></w:pPr>
      <w:r><w:rPr><w:b/></w:rPr><w:t>2. Assessment &amp; Grading Breakdown</w:t></w:r>
    </w:p>

    <w:p>
      <w:r><w:t>All assignments and lab exercises must be submitted before the deadline on the course portal. Late submissions without prior dean authorization will incur a 10% penalty per calendar day.</w:t></w:r>
    </w:p>

    <!-- Table -->
    <w:tbl>
      <w:tr>
        <w:tc><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Evaluation Component</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Weight</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Schedule</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Programming Labs (5 Total)</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>25%</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Bi-weekly submissions</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Midterm Examination</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>25%</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Week 7 (Room 304)</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Systems Final Project</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>20%</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Week 13 Demo</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Comprehensive Final Exam</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>30%</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Final Exam Week</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>

    <!-- Page Break -->
    <w:p><w:r><w:br w:type="page"/></w:r></w:p>

    <!-- Heading 3: Policies -->
    <w:p>
      <w:pPr><w:pStyle w:val="Heading1"/></w:pPr>
      <w:r><w:rPr><w:b/></w:rPr><w:t>3. Attendance &amp; Classroom Expectations</w:t></w:r>
    </w:p>

    <w:p>
      <w:r><w:t>University policy mandates a minimum of 75% attendance to qualify for the final exam. Attendance will be recorded via your student mobile app at the start of each session.</w:t></w:r>
    </w:p>

    <w:p>
      <w:r><w:rPr><w:b/></w:rPr><w:t>Office Hours:</w:t></w:r>
      <w:r><w:t> Tuesdays &amp; Thursdays 2:00 PM - 4:00 PM, Engineering Hall Room 412.</w:t></w:r>
    </w:p>
  </w:body>
</w:document>`);

  const buffer = await zip.generateAsync({ type: 'nodebuffer' });
  fs.writeFileSync('public/sample-syllabus.docx', buffer);
  console.log('Sample DOCX created at public/sample-syllabus.docx');
}

createSampleDOCX();
