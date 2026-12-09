import assert from 'assert';
import { calculateHaversineDistance, DAYS_OF_WEEK } from '../src/lib/dates.js';
import { parseGoogleMapsLink, checkProximity } from '../src/lib/geo.js';
import { parsePPTX } from '../src/lib/pptxParser.js';
import { parseDOCX } from '../src/lib/docxParser.js';
import { detectFileType } from '../src/lib/materialsDb.js';
import fs from 'fs';

console.log('Running Planner verification tests...\n');

// 1. Notification Weekday Calculation Verification
console.log('Test 1: Capacitor Weekday calculation');
// In Capacitor: Sunday = 1, Monday = 2, Tuesday = 3, Wednesday = 4, Thursday = 5, Friday = 6, Saturday = 7
// JS getDay(): Sunday = 0, Monday = 1, Tuesday = 2, Wednesday = 3, Thursday = 4, Friday = 5, Saturday = 6
function calculateCapacitorSchedule(sessionDayOfWeek, startTime, leadMinutes) {
  const [sh, sm] = startTime.split(':').map(Number);
  let targetMin = sh * 60 + sm - leadMinutes;
  let targetDay = sessionDayOfWeek;
  if (targetMin < 0) {
    targetMin += 24 * 60;
    targetDay = (targetDay - 1 + 7) % 7;
  }
  const targetHour = Math.floor(targetMin / 60);
  const targetMinute = targetMin % 60;
  const capacitorWeekday = targetDay + 1;
  return { capacitorWeekday, targetHour, targetMinute };
}

// User case: Tuesday (dayOfWeek = 2), 7:00 PM (19:00), 15 min reminder
// Expected: Capacitor Weekday 3 (Tuesday), 18:45
const resTuesday = calculateCapacitorSchedule(2, '19:00', 15);
assert.strictEqual(resTuesday.capacitorWeekday, 3, 'Tuesday must map to Capacitor Weekday 3 (Tuesday)');
assert.strictEqual(resTuesday.targetHour, 18);
assert.strictEqual(resTuesday.targetMinute, 45);
console.log('  Passed: Tuesday 19:00 reminder is scheduled for Tuesday at 18:45 (Capacitor Weekday 3)');

// Midnight wrap case: Monday (dayOfWeek = 1), 00:10, 15 min reminder
// Target: Sunday (dayOfWeek = 0 -> Capacitor Weekday 1), 23:55
const resMidnight = calculateCapacitorSchedule(1, '00:10', 15);
assert.strictEqual(resMidnight.capacitorWeekday, 1, 'Monday midnight wrap must map to Sunday (Capacitor Weekday 1)');
assert.strictEqual(resMidnight.targetHour, 23);
assert.strictEqual(resMidnight.targetMinute, 55);
console.log('  Passed: Midnight underflow correctly wraps to Sunday at 23:55');

// 2. Proximity & Haversine Distance
console.log('\nTest 2: Campus Haversine Distance');
// Distance between Stanford campus (37.4275, -122.1697) and nearby point (37.4280, -122.1700)
const dist = calculateHaversineDistance(37.4275, -122.1697, 37.4280, -122.1700);
assert(dist > 0 && dist < 150, `Distance ${dist}m should be ~60m`);
const proxInside = checkProximity({
  currentLat: 37.4275,
  currentLng: -122.1697,
  campusLat: 37.4280,
  campusLng: -122.1700,
  alertDistanceMeters: 500
});
assert.strictEqual(proxInside.isNear, true);
console.log(`  Passed: Distance computed ${dist}m, correctly within 500m geofence`);

// 3. Google Maps Link Parsing
console.log('\nTest 3: Google Maps Link Parsing');
const link1 = parseGoogleMapsLink('https://www.google.com/maps/@37.774921,-122.419416,15z');
assert.strictEqual(link1.success, true);
assert.strictEqual(link1.lat, 37.774921);
assert.strictEqual(link1.lng, -122.419416);

const link2 = parseGoogleMapsLink('40.7128, -74.0060');
assert.strictEqual(link2.success, true);
assert.strictEqual(link2.lat, 40.7128);
assert.strictEqual(link2.lng, -74.006);

const link3 = parseGoogleMapsLink('https://www.google.com/maps/place/Data/@-1.2921,36.8219,17z');
assert.strictEqual(link3.success, true);
assert.strictEqual(link3.lat, -1.2921);
assert.strictEqual(link3.lng, 36.8219);
console.log('  Passed: All Google Maps link coordinate patterns correctly extracted');

// 4. Sample PPTX Parser Verification
console.log('\nTest 4: PPTX Parser with Sample Lecture Slides');
const pptxBuffer = fs.readFileSync('public/sample-lecture.pptx');
const pptxResult = await parsePPTX(pptxBuffer);
assert.strictEqual(pptxResult.success, true);
assert.strictEqual(pptxResult.totalSlides, 3);
assert(pptxResult.slides[0].title.includes('Data Structures'));
assert(pptxResult.slides[1].title.includes('Binary Search Tree'));
console.log(`  Passed: Successfully parsed PPTX with ${pptxResult.totalSlides} slides and extracted content`);

// 5. Sample PDF Verification
console.log('\nTest 5: PDF Verification');
const pdfBuffer = fs.readFileSync('public/sample-lecture.pdf');
assert(pdfBuffer.toString().startsWith('%PDF-1.4'));
console.log('  Passed: Sample PDF verified');

// 6. DOCX Parser Verification
console.log('\nTest 6: Word Document (.docx) Parser with Course Syllabus');
const docxBuffer = fs.readFileSync('public/sample-syllabus.docx');
const docxResult = await parseDOCX(docxBuffer);
assert.strictEqual(docxResult.success, true);
assert.strictEqual(docxResult.totalPages, 3);
assert(docxResult.pages[0].title.includes('Course Syllabus'));
assert(docxResult.pages[1].title.includes('Grading Breakdown'));
assert(docxResult.pages[2].title.includes('Attendance & Classroom'));
console.log(`  Passed: Successfully parsed DOCX with ${docxResult.totalPages} pages, headings, tables, and text`);

// 7. File Type Detection
console.log('\nTest 7: File Type Detection');
assert.strictEqual(detectFileType('syllabus.docx'), 'docx');
assert.strictEqual(detectFileType('notes.doc'), 'doc');
assert.strictEqual(detectFileType('slides.pptx'), 'pptx');
assert.strictEqual(detectFileType('deck.ppt'), 'ppt');
assert.strictEqual(detectFileType('handout.pdf'), 'pdf');
console.log('  Passed: File type detection works for docx, doc, pptx, ppt, and pdf');

console.log('\nALL 7 TEST SUITES PASSED CLEANLY!\n');

