import {
    useCreateLabMachineMutation,
    useCreateMachineFolderMutation,
    useGetLabMachinesQuery,
    useGetMachineFoldersQuery,
    useUpdateLabMachineMutation,
    useUpdateMachineFolderMutation,
} from '../../../services/api/MachineLabApi';
import { saveOrAlert } from './machineLabUtils';

const NO_ITEMS = [];
// Machines added by others show up when a page is opened again
const REFRESH = { refetchOnMountOrArgChange: 30 };

/** Folders and machines of Machine Lab. `error` is only set while there is nothing to show. */
export function useMachineLab() {
    const folders = useGetMachineFoldersQuery(undefined, REFRESH);
    const machines = useGetLabMachinesQuery(undefined, REFRESH);
    return {
        folders: folders.data || NO_ITEMS,
        machines: machines.data || NO_ITEMS,
        isLoading: folders.isLoading || machines.isLoading,
        error: (!folders.data && folders.error) || (!machines.data && machines.error) || null,
        retry: () => {
            folders.refetch();
            machines.refetch();
        },
    };
}

/** Both return the saved record, or null after telling the user why it was not saved. */
export function useSaveMachineLab() {
    const [createMachine] = useCreateLabMachineMutation();
    const [updateMachine] = useUpdateLabMachineMutation();
    const [createFolder] = useCreateMachineFolderMutation();
    const [updateFolder] = useUpdateMachineFolderMutation();
    return {
        saveMachine: (values, id) => saveOrAlert(id ? updateMachine({ id, ...values }) : createMachine(values)),
        saveFolder: (values, id) => saveOrAlert(id ? updateFolder({ id, ...values }) : createFolder(values)),
    };
}
