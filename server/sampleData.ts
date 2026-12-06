import type { EvalCase, SourceType } from '../shared/types.ts';

export interface SampleSourceSpec {
  name: string;
  type: SourceType;
  text: string;
}

export const SAMPLE_SOURCES: SampleSourceSpec[] = [
  {
    name: 'Q4_Engineering_Handbook_2026.txt',
    type: 'txt',
    text: `Engineering Operations — Q4 2026 Employee Handbook
Engineering Lead: Kavitha Ramanathan (Office: Building B, Floor 3, Desk 312)
HR & IT Contact: Arjun Nair — arjun.hr@company.com | Phone: +91 98401 22334 | Employee ID: 22EMP1084

1. Core Hours & Hybrid Standups
Product standups run Mondays and Wednesdays from 10:00 AM to 11:30 AM in Conference Room B-204.
Architecture workshops are held Fridays 2:00 PM - 4:00 PM in Innovation Lab 2.

2. Key Milestones & Deadlines
- Project Apollo API Freeze: Due on 2026-12-10 by 11:59 PM on the internal tracker.
- Q4 Performance Review Session: Scheduled for December 18, 2026 (2026-12-18) from 10:00 AM to 12:00 PM in Conference Room B-204.
- Annual Security Compliance Training: Due December 22, 2026 (2026-12-22).

3. Expense & Leave Policy
Approved travel claims must be filed within 14 days via the Payroll Portal.`,
  },
  {
    name: 'Engineering_Team_WhatsApp.txt',
    type: 'whatsapp',
    text: `[01/12/2026, 09:14:10 AM] Priya S: Hey team! Did anyone confirm the Project Apollo API Freeze time?
[01/12/2026, 09:16:02 AM] +91 98765 43210: Yes, Apollo API Freeze is due Dec 10 by 11:59 PM. Also my employee ID 23EMP2041 got activated on Jira.
[03/12/2026, 04:42:18 PM] Team Lead Karthik: IMPORTANT UPDATE from Kavitha: Because of the Annual Client Summit, the Q4 Performance Review Session has been rescheduled from December 18 to December 23, 2026 (2026-12-23) at 10:00 AM!
[03/12/2026, 04:43:05 PM] Team Lead Karthik: Also note the Q4 Performance Review venue is moved from Conference Room B-204 to Executive Briefing Room E-101. Please arrive 15 mins early.
[04/12/2026, 11:05:30 AM] Meera K: Thanks Karthik! Anyone syncing on the security module? Email me at meera.k@company.com or text 91234 56789.`,
  },
  {
    name: 'Annual_Company_Summit_Notice.txt',
    type: 'paste',
    text: `Trivora Annual Product Summit 2026 — Employee Circular
Registration Deadline: December 14, 2026 (2026-12-14) at 6:00 PM.
Venue: Innovation Center Auditorium (Ground Floor).
Team Size: 2 to 4 employees per demo pod. Hardware test kits available from the Platform Desk.
Coordinator Helpline: +91 90011 44556 | events@trivora-corp.org`,
  },
];

export const SAMPLE_EVAL_CASES: Omit<EvalCase, 'id'>[] = [
  {
    question: 'When is the Q4 Performance Review Session and where is it held?',
    expectedAnswer:
      'The Q4 Performance Review Session was rescheduled to December 23, 2026 at 10:00 AM in Executive Briefing Room E-101 (updated from Dec 18 in B-204).',
    expectedSource: 'Engineering_Team_WhatsApp.txt',
    expectRefusal: false,
  },
  {
    question: 'What is the registration deadline and pod size for the Trivora Annual Product Summit?',
    expectedAnswer:
      'Registration closes on December 14, 2026 at 6:00 PM at the Innovation Center Auditorium, and team size is 2 to 4 employees.',
    expectedSource: 'Annual_Company_Summit_Notice.txt',
    expectRefusal: false,
  },
  {
    question: 'When is the Project Apollo API Freeze due?',
    expectedAnswer: 'Project Apollo API Freeze is due on December 10, 2026 by 11:59 PM.',
    expectedSource: 'Q4_Engineering_Handbook_2026.txt',
    expectRefusal: false,
  },
  {
    question: 'What is the Wi-Fi password for the Rooftop Cafeteria?',
    expectedAnswer: "I don't have this information.",
    expectedSource: '',
    expectRefusal: true,
  },
];

export const SAMPLE_SOURCES_MANAGER: SampleSourceSpec[] = [
  {
    name: 'Q4_Department_Operations_Plan.txt',
    type: 'txt',
    text: `Engineering Department — Manager Operations Plan (Q4 2026)
Department Manager: Kavitha Ramanathan | Office: Building B-312
HR Business Partner: Arjun Nair (arjun.hr@company.com, +91 98401 22334, ID: 22EMP1084)

1. Team & Workspace Allocation
- Weekly Leadership Sync: Conference Room B-204 (Mon & Wed, 10:00 AM - 11:30 AM).
- Friday Architecture Review: Innovation Lab 2 (2:00 PM - 4:00 PM).

2. Appraisal & Operations Milestones
- Q4 Performance Review Date: December 18, 2026 (2026-12-18), 10:00 AM - 12:00 PM in Conference Room B-204.
- Final Compensation Sign-Off Deadline: December 29, 2026 (2026-12-29) by 5:00 PM on HRIS Portal.
- Hiring Rubric Freeze: December 11, 2026 (2026-12-11).`,
  },
  {
    name: 'HR_Policy_Circular_Dec2026.txt',
    type: 'paste',
    text: `People Operations — Manager Administrative Circular
Ref: HR Memo #OPS-2026-19 (2026-12-03)
1. Due to the Annual Client Summit, the Q4 Performance Review Date is shifted from December 18 to December 23, 2026 (2026-12-23) at 10:00 AM.
2. Review Venue Update: Q4 Performance Review will be held in Executive Briefing Room E-101 instead of Conference Room B-204.
3. All managers must upload calibrated appraisal packets to People Ops by December 19, 2026 (2026-12-19).
People Ops Helpline: +91 90011 44556 | peopleops@company.com`,
  },
  {
    name: 'Team_Leads_WhatsApp.txt',
    type: 'whatsapp',
    text: `[02/12/2026, 05:10:00 PM] Arjun HR: Kavitha, Innovation Lab 2 has an HVAC maintenance shutdown on Dec 11.
[02/12/2026, 05:14:20 PM] Kavitha: Noted Arjun. Keep Friday Architecture Review in Innovation Lab 2 for this week, and confirm backup room B-105 only if maintenance extends.
[04/12/2026, 09:30:12 AM] Priya Lead: Final Compensation Sign-Off Deadline remains December 29, 2026 at 5:00 PM per VP Operations email.`,
  },
];

export const SAMPLE_EVAL_CASES_MANAGER: Omit<EvalCase, 'id'>[] = [
  {
    question: 'What is the updated Q4 Performance Review date and venue per the HR circular?',
    expectedAnswer:
      'The Q4 Performance Review was shifted to December 23, 2026 at 10:00 AM in Executive Briefing Room E-101.',
    expectedSource: 'HR_Policy_Circular_Dec2026.txt',
    expectRefusal: false,
  },
  {
    question: 'When must managers upload calibrated appraisal packets to People Ops?',
    expectedAnswer: 'Calibrated appraisal packets must be uploaded by December 19, 2026.',
    expectedSource: 'HR_Policy_Circular_Dec2026.txt',
    expectRefusal: false,
  },
  {
    question: 'When is the final compensation sign-off deadline on the HRIS Portal?',
    expectedAnswer: 'December 29, 2026 by 5:00 PM.',
    expectedSource: 'Q4_Department_Operations_Plan.txt',
    expectRefusal: false,
  },
  {
    question: 'What is the catering budget approved for the Executive Offsite?',
    expectedAnswer: "I don't have this information.",
    expectedSource: '',
    expectRefusal: true,
  },
];
