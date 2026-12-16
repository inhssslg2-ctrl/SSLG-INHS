export const INHS_PROGRAMS = [
  'Regular Class',
  'SPSTE',
  'SPBE',
  'SPFLK',
  'STVEP',
  'SPS',
  'SPJ',
  'ARTS',
  'PSSN',
  'SHS',
];

export const GRADE_LEVELS = [
  { value: 'Grade 7', programs: 'jhs' },
  { value: 'Grade 8', programs: 'jhs' },
  { value: 'Grade 9', programs: 'jhs' },
  { value: 'Grade 10', programs: 'jhs' },
  { value: 'Grade 11', programs: 'shs' },
  { value: 'Grade 12', programs: 'shs' },
];

export const ADMIN_ROLES = [
  { value: 'president', label: 'President', rank: 7 },
  { value: 'vice_president', label: 'Vice President', rank: 6 },
  { value: 'secretary', label: 'Secretary', rank: 5 },
  { value: 'treasurer', label: 'Treasurer', rank: 4 },
  { value: 'auditor', label: 'Auditor', rank: 3 },
  { value: 'pio', label: 'Public Information Officer', rank: 2 },
  { value: 'protocol_officer', label: 'Protocol Officer', rank: 1 },
];

export const DEFAULT_OFFICERS = [
  {
    id: 'seed-president',
    full_name: 'SSLG President',
    position: 'President',
    bio: 'Committed to leading the Iloilo National High School learner body with integrity, unity, and inclusive service throughout the school year.',
    image_path: '/assets/images/officers/president.png',
    display_order: 1,
  },
  {
    id: 'seed-vp',
    full_name: 'SSLG Vice President',
    position: 'Vice President',
    bio: 'Supporting student-led programs, inter-club collaboration, and learner welfare initiatives across Junior and Senior High School.',
    image_path: '/assets/images/officers/vp.jpg',
    display_order: 2,
  },
  {
    id: 'seed-secretary',
    full_name: 'SSLG Secretary',
    position: 'Secretary',
    bio: 'Ensuring transparent documentation, official resolutions, and timely communication for every INHS student.',
    image_path: '/assets/images/officers/secretary.jpg',
    display_order: 3,
  },
];

export const DEFAULT_ANNOUNCEMENTS = [
  {
    id: 'seed-ann-1',
    title: 'Welcome to SSLG StudentSphere — Official INHS SSLG Portal',
    content:
      'Mabuhay, INHS learners! Explore official advisories, student-led projects, passed resolutions, and submit your suggestions directly through our new StudentSphere platform.',
    published_at: '2026-08-25T08:00:00',
    tag: 'general',
  },
  {
    id: 'seed-ann-2',
    title: 'LakTun 2026: DoraKada Adventure Campus Orientation Schedule',
    content:
      'All incoming Grade 7 and Grade 11 learners are invited to join LakTun 2026! Please bring your school ID slip, water tumbler, and assemble at the INHS covered gym by 7:30 AM.',
    published_at: '2026-08-28T09:30:00',
    tag: 'reminder',
  },
  {
    id: 'seed-ann-3',
    title: 'Call for Student Volunteers: Brigada Eskwela & Campus Greening',
    content:
      'Sign up with your homeroom class officers or visit the SSLG Office from Monday to Friday (8:00 AM – 5:00 PM) to join our community service committees.',
    published_at: '2026-09-02T13:00:00',
    tag: 'general',
  },
];

export const DEFAULT_RESOLUTIONS = [
  {
    id: 'seed-res-1',
    resolution_number: 'Resolution No. 2026-001',
    title: 'A Resolution Establishing the SSLG StudentSphere Digital Transparency & Feedback Portal',
    description:
      'Adopting an official online platform for Iloilo National High School learners to view SSLG announcements, resolutions, officer directories, and submit verified student concerns.',
    passed_at: '2026-08-20',
  },
  {
    id: 'seed-res-2',
    resolution_number: 'Resolution No. 2026-002',
    title: 'A Resolution Approving LakTun 2026 Campus Tour and Freshmen Integration Program',
    description:
      'Authorizing the conduct of guided campus tours, peer mentorship booths, and orientation sessions for newly enrolled Grade 7 and Grade 11 learners.',
    passed_at: '2026-08-24',
  },
  {
    id: 'seed-res-3',
    resolution_number: 'Resolution No. 2026-003',
    title: 'A Resolution Institutionalizing Monthly Learner Leadership & Club Coordination Assemblies',
    description:
      'Convening accredited school clubs, special program representatives, and grade-level councils every first Friday of the month to align student welfare initiatives.',
    passed_at: '2026-09-01',
  },
];
