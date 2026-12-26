import { useSelector } from 'react-redux';
import { hasPermission } from '../../../utils/requisition/topicStore';

/** What the signed-in user may do in Machine Lab. The server checks the same rules. */
export default function useSlotUser() {
    const user = useSelector((state) => state.auth?.user);
    const userId = String(user?.id ?? user?._id ?? '');
    const canManage = hasPermission(user, 'machine_lab:manage');
    const isOwn = (booking) => userId !== '' && String(booking.bookedById) === userId;
    return {
        /** Add, edit and delete machines and folders */
        canManage,
        canComplete: hasPermission(user, 'machine_lab:complete'),
        isOwn,
        canCancel: (booking) => !booking.completedAt && (canManage || isOwn(booking)),
    };
}
