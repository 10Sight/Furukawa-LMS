import { useMemo } from 'react';
import { addMonths, format } from 'date-fns';
import { useGetMachineAvailabilityQuery } from '../../../services/api/MachineLabApi';
import { groupByDateAndHour } from './machineSlotUtils';

/** Shows bookings of other people, and Scheduled becoming Pending, while a page stays open. */
export const LIVE = { pollingInterval: 60_000, refetchOnMountOrArgChange: true };

/** Whole years, so that going to the next month seldom needs a new request. */
const toYears = (machineId, first, last) => ({ machineId, from: `${first.slice(0, 4)}-01-01`, to: `${last.slice(0, 4)}-12-31` });

/**
 * Bookings of a machine for the visible months and the chosen dates, which may be months apart.
 * `bookings`: { [yyyy-MM-dd]: { [hour]: booking } }. Until `isReady`, a missing booking does not mean free.
 */
export function useMachineBookings(machineId, { firstMonth, monthCount, sortedDates }) {
    const visibleYears = toYears(machineId, format(firstMonth, 'yyyy-MM-dd'), format(addMonths(firstMonth, monthCount - 1), 'yyyy-MM-dd'));
    let chosenYears = visibleYears;
    if (sortedDates.length > 0) {
        const years = toYears(machineId, sortedDates[0], sortedDates.at(-1));
        // The same request as above needs no loading
        if (years.from < visibleYears.from || years.to > visibleYears.to) chosenYears = years;
    }
    const visible = useGetMachineAvailabilityQuery(visibleYears, LIVE);
    const chosen = useGetMachineAvailabilityQuery(chosenYears, LIVE);
    const bookings = useMemo(
        () => groupByDateAndHour([...(visible.currentData || []), ...(chosen.currentData || [])]),
        [visible.currentData, chosen.currentData]
    );
    const isReady = Boolean(visible.currentData && chosen.currentData);
    return {
        bookings,
        isReady,
        error: isReady ? null : visible.error || chosen.error || null,
        retry: () => {
            visible.refetch();
            chosen.refetch();
        },
    };
}
