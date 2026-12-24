import { getSessionDateDisplay } from '../../utils/badmintonLogic';

/**
 * Alert text as it reads in the app. The stored sentence also has to work as a system notification,
 * so it names the club, writes dates in full and says to tap; here the club has its own line, dates
 * are short and the row or toast is already the button.
 */
export function describeNotificationBody(body: string, clubName: string | undefined): string {
  let text = body;
  if (clubName) {
    if (text.startsWith(`${clubName}: `)) text = text.slice(clubName.length + 2);
    text = text.replace(` (${clubName})`, '');
  }
  text = text.replace(/\b\d{4}-\d{2}-\d{2}\b/g, (iso) => getSessionDateDisplay(iso).compactLabel);
  text = text.replace(/\s*Tap to [^.]*\.?$/, '');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// Words the stored titles write in title case. Listed one by one so that names keep their capitals.
const TITLE_WORDS =
  /(?<=\s)(Sessions?|Fees?|Finalized|Waived|Confirmed|Payment|Received|Full|Updated|Changed|Share|Your|From|To|Added|Removed|Guests?|Players?|Join|Joined|Left|New|Reported|Partial|Paid|Pressed|Pass|Not|Cancelled|Approved|Asked|Requests?|Bills?|Open)\b/g;

/** A stored title in sentence case, without the session or club name that the text below repeats. */
export function describeNotificationTitle(title: string): string {
  const dot = title.indexOf(' · ');
  const inBrackets = dot > 0 && title.slice(0, dot).includes('(');
  const head = dot > 0 && !inBrackets ? title.slice(0, dot) : title.replace(' · ', ', ');
  return head
    .replace(TITLE_WORDS, (word) => word.toLowerCase())
    .replace(' pressed paid', ' reported a payment')
    .replace(' reported partial paid', ' reported a part payment');
}
