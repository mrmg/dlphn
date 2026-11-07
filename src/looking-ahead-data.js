// School vault + Mark-approved Reception parent update (11 October 2026).
// Keep source attribution on entries; never infer Reception tasks for Year 4.
// Mark's 1 Nov correction: Year 4 Games/Fixtures are hockey; full hockey equipment is required.
// School letters supplied by Mark: Whole School Letter - STEM Week Letter.pdf; Reception Letter 16 October.pdf.
// Newsletter: https://dolphinschool.schoolnewsletters.co.uk/weekly-update-16-october-2026/
const both = ['year4', 'reception'];
const school = 'School calendar';
const parent = 'Parent update';
const stemLetter = 'Whole-school STEM letter';
const receptionLetter = 'Reception letter (16 Oct)';
const newsletter = 'School newsletter (16 Oct)';
export const LOOKING_AHEAD = {
  events: [
    { id: 'y4-parents', date: '2026-10-12', title: "Year 4 Parents’ Evening", views: ['year4'], source: school },
    { id: 'lookout', date: '2026-10-13', title: 'Lookout Discovery Centre trip', note: 'Morning trip to Bracknell. Packed lunch required.', views: ['reception'], source: 'School calendar + parent update' },
    { id: 'flu', date: '2026-10-16', title: 'Flu vaccination', note: 'Morning. Complete the vaccination form.', views: both, source: 'School calendar + parent update' },
    { id: 'football-oct', date: '2026-10-16', title: 'U9 mixed football fixtures', note: 'Full PE kit, boots and shin pads. Team selection is not shown here.', views: ['year4'], source: 'School fixtures' },
    { id: 'half-term', date: '2026-10-17', endDate: '2026-11-01', title: 'Half term', note: 'School closed; back on Monday 2 November.', views: both, source: 'School term dates' },
    { id: 'camp', date: '2026-10-19', endDate: '2026-10-23', title: 'Dolphin holiday camp', note: 'Booking required; limited spaces.', views: both, source: parent },
    { id: 'return', date: '2026-11-02', title: 'Back to school', views: both, source: 'School term dates + parent update' },
    { id: 'stem-week', date: '2026-11-02', endDate: '2026-11-05', title: 'Space STEM Week', note: 'Space-themed activities across the curriculum, including Early Years STEM.', views: both, source: stemLetter },
    { id: 'science-fair-due', date: '2026-11-05', title: 'Science Fair projects due by 9am', note: 'Bring the project to the form room, labelled with pupil full name and year group. Prepare to explain the purpose, question, method, results and originality; leave clear display notes if absent for judging. The letter describes Science Fair work from Years 3-9.', views: ['year4'], source: stemLetter },
    { id: 'reception-homework-nov', date: '2026-11-05', title: 'Reception home activities due', note: 'Green/red words, sounds and tricky words to/the, daily reading with ticks/comments, handwriting formation and subitising 1-3.', views: ['reception'], source: receptionLetter },
    { id: 'stem-lunch', date: '2026-11-05', title: 'Pre-ordered BBQ or packed lunch', note: 'No alternative hot lunch. Pupils without a pre-ordered BBQ meal must bring a packed lunch. Pupils eat at their normal lunchtime; families collect pre-ordered food at the BBQ Station. £5 per hot food item, charged to sundries.', views: both, source: stemLetter },
    { id: 'stem-showcase', date: '2026-11-05', title: 'STEM showcase and BBQ', note: 'Space STEM Showcase 14:00-15:35. Arrive 14:00-14:15 at the Languages Room/Basilica. Book one free ticket per family member; BBQ orders are a separate booking. Sign out at Reception for early collection.', views: both, source: stemLetter },
    { id: 'quiz', date: '2026-11-06', title: 'Curry and quiz night', note: '19:00. All parents invited; teams of 8-10. Fundraiser for the Lisbon football tour. Sign up via the school newsletter.', views: both, source: newsletter },
    { id: 'football-nov-6', date: '2026-11-06', title: 'Year 4 football fixtures', note: 'Full PE kit, boots and shin pads. Team selection is not shown here.', views: ['year4'], source: 'School fixtures (football replaces hockey this Friday only)' },
    { id: 'hockey-nov', date: '2026-11-27', title: 'U9 girls hockey fixtures', note: 'Full PE kit, gum shield, hockey stick, shin pads and boots. Team selection is not shown here.', views: ['year4'], source: 'School fixtures + Mark kit update' },
    { id: 'norden', date: '2026-12-04', title: 'Norden Farm show trip', note: 'Reception and Nursery. Date also confirmed in the Reception letter of 16 October.', views: ['reception'], source: school + ' + Reception letter' },
    { id: 'hockey-dec', date: '2026-12-04', title: 'U9 mixed hockey fixtures', note: 'Full PE kit, gum shield, hockey stick, shin pads and boots. Team selection is not shown here.', views: ['year4'], source: 'School fixtures + Mark kit update' },
    { id: 'pre-prep-show', date: '2026-12-08', title: 'Pre-Prep Christmas Show', note: '14:00, Hall.', views: ['reception'], source: school },
    { id: 'charities', date: '2026-12-10', title: 'Christmas Charities Fair', note: 'School calendar: 13:30–15:30. Parent update lists 15:00; check the latest school notice for attendance details.', views: both, source: 'School calendar + parent update' },
    { id: 'christmas-fair', date: '2026-12-11', title: 'Christmas Fair', note: '15:00–17:30.', views: both, source: school },
    { id: 'term-end', date: '2026-12-15', title: 'Last day of term', note: 'Full school day; normal collection times.', views: both, source: 'School calendar' }
  ],
  reminders: [
    { id: 'food-bank', title: 'Food-bank donations', note: 'Monday 12 October is the last day to bring donations.', expires: '2026-10-12', views: ['reception'], source: parent },
    { id: 'homework', title: 'Homework due', note: 'Thursday 15 October.', expires: '2026-10-15', views: ['reception'], source: parent },
    { id: 'flu-form', title: 'Vaccination form', note: 'Complete the form before Friday’s flu vaccinations.', expires: '2026-10-16', views: both, source: parent },
    { id: 'lost-property', title: 'Claim lost property', note: 'Unclaimed items are going to charity; no deadline was provided.', expires: '2026-10-16', views: ['reception'], source: parent },
    { id: 'stem-project', title: 'Half-term STEM project', note: 'See the class notice for project instructions.', expires: '2026-11-01', views: ['reception'], source: parent },
    { id: 'showcase-booking', title: 'Book Showcase tickets and BBQ separately', note: 'Every attending family member needs a free ticket in advance. BBQ food must also be pre-ordered; each form allows up to four items (£5 each). Use additional forms for more. No booking deadline is stated in the letter.', expires: '2026-11-05', views: both, source: stemLetter, links: [
      { label: 'Free Showcase tickets', href: 'https://www.ticketsource.com/dolphin-school/stem-showcase-5th-november-2026/2026-11-05/14:15/t-aayrypg' },
      { label: 'BBQ order form', href: 'https://forms.cloud.microsoft/e/S6cET6i71A' }
    ] },
    { id: 'science-confirmation', title: 'Confirm the Science Fair project', note: 'Update the confirmation form with the current plan. Prepare the project and explanatory display notes for Thursday 5 November, 9am.', expires: '2026-11-05', views: ['year4'], source: stemLetter, links: [
      { label: 'Project confirmation form', href: 'https://forms.cloud.microsoft/e/76rpkZPw2n' }
    ] }
  ]
};
