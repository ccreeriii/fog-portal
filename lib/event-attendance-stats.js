'use strict';

/**
 * Shared Event Attendance Metrics & Turnout Calculator (Sprint 1A).
 *
 * Definitions:
 * - arrived_count (total_arrived): Unique youth_id rows checked into this event.
 * - prereg_total: Unique youth_id rows in pre_registrations for this event.
 * - prereg_arrived: Checked-in attendees who are ALSO in pre_registrations for this event.
 * - turnout_rate: If prereg_total > 0, Math.min(100, Math.round((prereg_arrived / prereg_total) * 1000) / 10);
 *                 otherwise null (never > 100, never Infinity/NaN).
 * - first_timer_count: Checked-in attendees whose first-ever attendance is this event
 *                      (no chronologically earlier attendance row for another event).
 * - walkin_returning_count (walkin_count): Checked-in attendees NOT in pre_registrations
 *                                          AND NOT First-Timers.
 * - new_walkin_count (non_prereg_first_timer_count): Checked-in First-Timers who were NOT in pre_registrations.
 * - prereg_first_timer_count: Checked-in First-Timers who pre-registered online and arrived.
 *
 * Strict Additive Invariant (Option A):
 *   prereg_arrived + walkin_returning_count + new_walkin_count === arrived_count
 */

function computeTurnoutRate(arrivedFromExpected, expectedTotal) {
    const arrived = Number(arrivedFromExpected) || 0;
    const total = Number(expectedTotal) || 0;
    if (total <= 0) return null;
    const raw = Math.round((arrived / total) * 1000) / 10;
    return Math.max(0, Math.min(100, raw));
}

function deduplicateByYouthId(rows) {
    const seen = new Set();
    const result = [];
    for (const row of Array.isArray(rows) ? rows : []) {
        if (!row || row.youth_id == null) continue;
        const key = Number(row.youth_id);
        if (seen.has(key)) continue;
        seen.add(key);
        result.push(row);
    }
    return result;
}

function computeEventAttendanceStats(rosterRows, preRegRows) {
    const uniqueRoster = deduplicateByYouthId(rosterRows);
    const uniquePreReg = deduplicateByYouthId(preRegRows);

    const preRegYouthIds = new Set(uniquePreReg.map(r => Number(r.youth_id)));

    let preregArrived = 0;
    let firstTimerCount = 0;
    let nonPreregFirstTimerCount = 0;
    let walkinReturningCount = 0;
    let visitingGuestsCount = 0;

    const enrichedRoster = uniqueRoster.map(row => {
        const youthId = Number(row.youth_id);
        const isPreReg = preRegYouthIds.has(youthId);
        const hasEarlierAttendance = Boolean(Number(row.has_earlier_attendance));
        // Chronological first-timer: no earlier attendance row for another event.
        // Never misclassifies a returning member who attended an earlier event.
        const isFirstTimer = !hasEarlierAttendance;
        const isWalkinReturning = !isPreReg && !isFirstTimer;
        const isNewWalkin = !isPreReg && isFirstTimer;
        const isVisitingGuest = String(row.affiliation_type || '').trim() === 'guest_other_community';

        if (isPreReg) preregArrived += 1;
        if (isFirstTimer) {
            firstTimerCount += 1;
            if (isNewWalkin) nonPreregFirstTimerCount += 1;
        }
        if (isWalkinReturning) walkinReturningCount += 1;
        if (isVisitingGuest) visitingGuestsCount += 1;

        let attendanceCategory = 'walkin';
        if (isPreReg) attendanceCategory = 'prereg';
        else if (isNewWalkin) attendanceCategory = 'new_walkin';

        return {
            ...row,
            has_earlier_attendance: hasEarlierAttendance ? 1 : 0,
            is_prereg: isPreReg,
            is_first_timer: isFirstTimer,
            is_walkin_returning: isWalkinReturning,
            is_new_walkin: isNewWalkin,
            attendance_category: attendanceCategory
        };
    });

    const arrivedCount = enrichedRoster.length;
    const preregTotal = uniquePreReg.length;
    const turnoutRate = computeTurnoutRate(preregArrived, preregTotal);
    const preregFirstTimerCount = firstTimerCount - nonPreregFirstTimerCount;

    return {
        arrived_count: arrivedCount,
        total_arrived: arrivedCount,
        prereg_total: preregTotal,
        prereg_arrived: preregArrived,
        turnout_rate: turnoutRate,
        first_timer_count: firstTimerCount,
        new_walkin_count: nonPreregFirstTimerCount,
        non_prereg_first_timer_count: nonPreregFirstTimerCount,
        prereg_first_timer_count: preregFirstTimerCount,
        walkin_returning_count: walkinReturningCount,
        walkin_count: walkinReturningCount,
        visiting_guests_count: visitingGuestsCount,
        // Legacy backward-compatible aliases
        totalTurnout: arrivedCount,
        totalPreRegistered: preregTotal,
        preReg: preregArrived,
        walkins: walkinReturningCount,
        turnoutPercentage: turnoutRate !== null ? turnoutRate.toFixed(1) : null,
        roster: enrichedRoster,
        preRegList: uniquePreReg
    };
}

const EVENT_ROSTER_WITH_HISTORY_SQL = `
    SELECT
        a.id AS log_id,
        a.checked_in_at,
        a.is_walkin,
        a.youth_id,
        y.name,
        y.age,
        y.email,
        y.qr_code,
        y.profile_picture,
        y.affiliation_type,
        y.home_community_name,
        y.home_site_id,
        CASE WHEN EXISTS (
            SELECT 1
            FROM attendance a_prev
            LEFT JOIN events e_prev ON e_prev.id = a_prev.event_id
            WHERE a_prev.youth_id = a.youth_id
              AND a_prev.event_id != a.event_id
              AND (
                  (
                      COALESCE(e_prev.event_date, '') <> ''
                      AND COALESCE(e_curr.event_date, '') <> ''
                      AND (
                          e_prev.event_date < e_curr.event_date
                          OR (
                              e_prev.event_date = e_curr.event_date
                              AND (
                                  a_prev.checked_in_at < a.checked_in_at
                                  OR (a_prev.checked_in_at = a.checked_in_at AND a_prev.id < a.id)
                              )
                          )
                      )
                  )
                  OR (
                      (COALESCE(e_prev.event_date, '') = '' OR COALESCE(e_curr.event_date, '') = '')
                      AND (
                          a_prev.checked_in_at < a.checked_in_at
                          OR (a_prev.checked_in_at = a.checked_in_at AND a_prev.id < a.id)
                      )
                  )
              )
        ) THEN 1 ELSE 0 END AS has_earlier_attendance
    FROM attendance a
    JOIN youth y ON a.youth_id = y.id
    JOIN events e_curr ON e_curr.id = a.event_id
    WHERE a.event_id = ?
    ORDER BY a.checked_in_at DESC
`;

module.exports = {
    computeTurnoutRate,
    computeEventAttendanceStats,
    EVENT_ROSTER_WITH_HISTORY_SQL
};
