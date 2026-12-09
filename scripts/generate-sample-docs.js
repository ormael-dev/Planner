import fs from 'fs';
import path from 'path';

function createSimplePDF() {
  const content = `%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R 4 0 R 5 0 R] /Count 3 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 6 0 R /Resources << /Font << /F1 9 0 R >> >> >>
endobj
4 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 7 0 R /Resources << /Font << /F1 9 0 R >> >> >>
endobj
5 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 8 0 R /Resources << /Font << /F1 9 0 R >> >> >>
endobj
6 0 obj
<< /Length 174 >>
stream
BT
/F1 24 Tf
50 720 Td
(Computer Science 301 - Lecture 1) Tj
/F1 14 Tf
0 -40 Td
(Topic: Algorithms and Complexity Analysis) Tj
0 -30 Td
(1. Big-O Notation: O(1), O(n), O(n log n), O(n^2)) Tj
0 -30 Td
(2. Space vs Time Complexity Trade-offs) Tj
ET
endstream
endobj
7 0 obj
<< /Length 176 >>
stream
BT
/F1 24 Tf
50 720 Td
(Computer Science 301 - Lecture 1 (Cont.)) Tj
/F1 14 Tf
0 -40 Td
(Topic: Asymptotic Notations & Proofs) Tj
0 -30 Td
(1. Omega Notation: Lower Bound) Tj
0 -30 Td
(2. Theta Notation: Tight Bound) Tj
0 -30 Td
(3. Master Theorem for Divide-and-Conquer) Tj
ET
endstream
endobj
8 0 obj
<< /Length 150 >>
stream
BT
/F1 24 Tf
50 720 Td
(Computer Science 301 - Summary) Tj
/F1 14 Tf
0 -40 Td
(Key Takeaways for Midterm Exam:) Tj
0 -30 Td
(- Always analyze best, worst, and average cases.) Tj
0 -30 Td
(- Review recurrence relations.) Tj
ET
endstream
endobj
9 0 obj
<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>
endobj
xref
0 10
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000133 00000 n 
0000000257 00000 n 
0000000381 00000 n 
0000000505 00000 n 
0000000732 00000 n 
0000000961 00000 n 
0000001164 00000 n 
trailer
<< /Size 10 /Root 1 0 R >>
startxref
1235
%%EOF`;

  if (!fs.existsSync('public')) fs.mkdirSync('public', { recursive: true });
  fs.writeFileSync('public/sample-lecture.pdf', content);
  console.log('Sample PDF created at public/sample-lecture.pdf');
}

createSimplePDF();

