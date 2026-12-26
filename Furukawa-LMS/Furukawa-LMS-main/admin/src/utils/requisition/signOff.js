/**
 * Approve / Reject sign-offs of a checksheet (Checked By, Verified By, Received By).
 * They are kept as one line of text, the same way Approved By is, so they fit the existing database columns:
 *   "Asha Rao (26-12-2026) - Approved"
 *   "Asha Rao (26-12-2026) - Rejected | Reason: Wrong part"
 */
const MAX_LENGTH = 150; // size of the checked_by and verified_by columns
const MAX_NAME_LENGTH = 60;
const PATTERN = /^(.+) \((\d{2}-\d{2}-\d{4})\) - (Approved|Rejected)(?: \| Reason: ([\s\S]*))?$/;

export function createSignOff(status, name, reason = '') {
    const now = new Date();
    const date = [String(now.getDate()).padStart(2, '0'), String(now.getMonth() + 1).padStart(2, '0'), now.getFullYear()].join('-');
    const stamp = `${name.slice(0, MAX_NAME_LENGTH)} (${date}) - ${status}`;
    return reason ? `${stamp} | Reason: ${reason}` : stamp;
}

/** Longest rejection reason that still fits the database column. */
export function maxReasonLength(name) {
    return MAX_LENGTH - createSignOff('Rejected', name, ' ').length + 1;
}

/** Returns null for an empty value or a name typed by hand. */
export function parseSignOff(value) {
    const match = PATTERN.exec(String(value || '').trim());
    return match && { name: match[1], date: match[2], status: match[3], reason: match[4] || '' };
}

/** Short form for tables: the name, and whether it was rejected. */
export function getSignOffLabel(value) {
    const signOff = parseSignOff(value);
    if (!signOff) return value;
    return signOff.status === 'Rejected' ? `${signOff.name} (Rejected)` : signOff.name;
}
