import { loadPDCA, commitPDCA, addPDCA, updatePDCA, PDCA_STORAGE_KEY, createDefaultRows } from '../data/pdcaStore';
import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { getStoredUnit, saveStoredUnit, resolveCurrentUserId, PDCA_PLANTS, isRecordCreator, canEditRecord, getUserPrimaryDepartment } from '../data/recordFilters';
import pdcaApi from '@/services/api/pdcaApi.js';

export const PDCAContext = createContext(null);

function getInitialUserContext() {
  try {
    const raw = (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('user') : null) ||
                (typeof localStorage !== 'undefined' ? localStorage.getItem('user') : null);
    if (raw) {
      const u = JSON.parse(raw);
      if (u && (u.fullName || u.name || u.userName)) {
        const departments = (Array.isArray(u.departments) ? u.departments : []).filter(item => item && typeof item === 'object');
        const sections = Array.isArray(u.sections) ? u.sections : [];
        const sectionId = u.sectionId?.id || u.sectionId?._id || u.sectionId || u.sections?.[0]?.id || u.sections?.[0]?._id || u.sections?.[0];
        const section = (Array.isArray(sections) ? sections : []).find(item => String(item.id || item._id) === String(sectionId));
        const userDept = getUserPrimaryDepartment(u) || (typeof u.department === 'string' ? u.department : u.department?.name) || u.deptName || (departments[0]?.name || '');
        return {
          loading: false,
          user: {
            ...u,
            id: u.id || u._id || '',
            userId: u.id || u._id || '',
            name: u.fullName || u.name || u.userName || '',
            code: u.employeeId || u.empId || u.empCode || u.userName || '',
            empId: u.empId || u.employeeId || u.empCode || u.userName || '',
            userName: u.userName || '',
            email: u.email || '',
            role: u.role || 'EMPLOYEE',
            department: userDept,
            deptName: userDept,
            departments: u.departments || departments,
            section: section?.name || u.section?.name || u.sectionName || '',
            isAdmin: Boolean(u.isAdmin || u.role === 'ADMIN' || String(u.role || '').toUpperCase() === 'ADMIN' || String(u.role || '').toUpperCase() === 'SUPERADMIN')
          },
          section: {
            id: section?.id || section?._id || sectionId || '',
            name: section?.name || u.section?.name || u.sectionName || u.sectionId?.name || u.sections?.[0]?.name || ''
          },
          departments: departments.map(item => ({ id: item.id || item._id, name: item.name })),
          error: false
        };
      }
    }
  } catch (e) {
    console.error('Failed reading user from storage', e);
  }
  return { loading: true, departments: [], user: {}, section: {} };
}

export function PDCAProvider({ children, skipInitialFetch = false }) {
  const [userContext, setUserContext] = useState(getInitialUserContext);
  const [loading, setLoading] = useState(false);

  const currentUserId = resolveCurrentUserId(userContext?.user);
  const [selectedPlant, setSelectedPlantState] = useState(() => getStoredUnit(currentUserId));

  useEffect(() => {
    const userId = resolveCurrentUserId(userContext?.user);
    const validStored = getStoredUnit(userId);
    if (validStored !== 'Unit' && validStored !== selectedPlant) {
      setSelectedPlantState(validStored);
    }
  }, [userContext?.user]);

  const setSelectedPlant = useCallback((plant) => {
    const validPlant = (PDCA_PLANTS.includes(plant) || plant === 'All Unit') ? plant : 'All Unit';
    setSelectedPlantState(validPlant);
    const userId = resolveCurrentUserId(userContext?.user);
    saveStoredUnit(validPlant, userId);
  }, [userContext?.user]);

  useEffect(() => {
    const receive = event => {
      if (event.origin === window.location.origin && event.source === window.parent && event.data?.type === 'fme-cms-user-context') {
        if (event.data.token) {
          try {
            sessionStorage.setItem('token', event.data.token);
            sessionStorage.setItem('isLoggedIn', 'true');
            if (event.data.user) {
              sessionStorage.setItem('user', JSON.stringify(event.data.user));
            }
          } catch {}
        }
        setUserContext(prev => {
          const incomingUser = event.data?.user || {};
          const rawDept = getUserPrimaryDepartment(incomingUser) || (typeof incomingUser.department === 'string' ? incomingUser.department : incomingUser.department?.name) || incomingUser.deptName || prev?.user?.department || '';
          const mergedUser = {
            ...prev?.user,
            ...incomingUser,
            department: rawDept,
            deptName: rawDept,
            departments: incomingUser.departments || prev?.user?.departments || prev?.departments || [],
            role: incomingUser.role || prev?.user?.role || 'EMPLOYEE',
            isAdmin: Boolean(incomingUser.isAdmin || incomingUser.role === 'ADMIN' || prev?.user?.isAdmin || String(incomingUser.role || '').toUpperCase() === 'ADMIN')
          };
          return {
            ...prev,
            ...event.data,
            user: mergedUser,
            loading: false
          };
        });
      }
    };
    window.addEventListener('message', receive);
    try {
      window.parent.postMessage({ type: 'fme-cms-user-context-request', page: 'pdca' }, window.location.origin);
    } catch {}
    return () => window.removeEventListener('message', receive);
  }, []);

  const [data, publishData] = useState(() => {
    try { return loadPDCA([]); } catch { return []; }
  });

  const setData = useCallback(update => {
    let nextData;
    try {
      nextData = commitPDCA(update, []);
      publishData(nextData);
      return nextData;
    } catch (err) {
      // If localStorage quota is exceeded (e.g., large LPA sheets with base64 images),
      // still update in-memory React state without crashing the save flow.
      publishData(prev => {
        nextData = typeof update === 'function' ? update(prev) : update;
        return nextData;
      });
      console.warn('PDCA localStorage cache skipped due to storage limit:', err?.message || err);
      return nextData;
    }
  }, []);

  // Fetch real data from backend API
  const refreshData = useCallback(async () => {
    try {
      setLoading(true);
      const records = [];
      let page = 1;
      let total = Infinity;
      let receivedRecords = false;
      while (records.length < total) {
        const result = await pdcaApi.getRecords({ page, limit: 10 });
        const pageRecords = result?.records || (Array.isArray(result) ? result : null);
        if (!Array.isArray(pageRecords)) break;
        receivedRecords = true;
        records.push(...pageRecords);
        total = Number(result?.total);
        if (!pageRecords.length || pageRecords.length < 10 || !Number.isFinite(total)) break;
        page += 1;
      }
      if (receivedRecords) {
        publishData(records);
        try { commitPDCA(records, []); } catch {}
      }
    } catch (err) {
      console.warn('Could not fetch records from backend, using cached records:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (skipInitialFetch) return;
    refreshData();
  }, [refreshData, skipInitialFetch]);

  useEffect(() => {
    const sync = event => {
      if (event.key !== PDCA_STORAGE_KEY) return;
      try { publishData(loadPDCA([])); }
      catch { showToast('Saved PDCA records could not be loaded. Please keep your form open.'); }
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  const [toastMessage, setToastMessage] = useState(null);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleAddPDCA = async (newItem) => {
    const itemWithSheet = {
      ...newItem,
      sheet: {
        headerInfo: newItem.sheet?.headerInfo || {
          topicName: newItem.topic || '',
          preparedBy: newItem.createdBy?.name || '',
          auditNo: '',
          attendees: ''
        },
        ...newItem.sheet,
        rows: (Array.isArray(newItem.sheet?.rows) && newItem.sheet.rows.length > 0)
          ? newItem.sheet.rows
          : createDefaultRows(10)
      }
    };
    try {
      const created = await pdcaApi.createRecord(itemWithSheet);
      const savedRecord = created || itemWithSheet;
      const finalized = {
        ...savedRecord,
        sheet: {
          headerInfo: savedRecord.sheet?.headerInfo || itemWithSheet.sheet.headerInfo,
          ...savedRecord.sheet,
          rows: (Array.isArray(savedRecord.sheet?.rows) && savedRecord.sheet.rows.length > 0)
            ? savedRecord.sheet.rows
            : itemWithSheet.sheet.rows
        }
      };
      setData(records => addPDCA(records, finalized));
      showToast(`✓ Created: ${finalized.id}`);
      await refreshData();
      return finalized;
    } catch (err) {
      setData(records => addPDCA(records, itemWithSheet));
      showToast(`✓ Created: ${itemWithSheet.id}`);
      return itemWithSheet;
    }
  };

  const isCreator = useCallback((record) => {
    return isRecordCreator(record, userContext?.user);
  }, [userContext?.user]);

  const handleUpdatePDCA = async (updated) => {
    if (!canEditRecord(updated, userContext?.user)) {
      showToast('Forbidden: Only members of the same department or the creator can edit this record.');
      return;
    }
    try {
      await pdcaApi.updateRecord(updated.id, updated);
      await refreshData();
    } catch (err) {
      console.warn('Backend update error, saving locally:', err);
    }
    setData(records => updatePDCA(records, updated));
    showToast(`✓ Updated: ${updated.id}`);
  };

  const handleDeletePDCA = async (id) => {
    const isUserAdmin = Boolean(userContext?.user?.role === 'admin' || userContext?.user?.isAdmin);
    if (!isUserAdmin) {
      showToast('Forbidden: Only administrators have access to delete records.');
      return;
    }
    try {
      await pdcaApi.deleteRecord(id);
    } catch (err) {
      console.warn('Backend delete error:', err);
    }
    const nextData = setData(prev => {
      const targetIndex = prev.findIndex(record => String(record.id) === String(id));
      if (targetIndex < 0) return prev;
      return prev.filter((_, index) => index !== targetIndex);
    });
    showToast(`Deleted ${id}`);
    return nextData;
  };

  const handleSaveMembers = async (itemId, members) => {
    const target = (data || []).find(record => String(record.id) === String(itemId));
    if (target && !isRecordCreator(target, userContext?.user)) {
      showToast('Forbidden: Only the employee who created this CFT record can assign members.');
      return;
    }
    try {
      await pdcaApi.updateCftMembers(itemId, members);
    } catch (err) {
      console.warn('Backend member update error:', err);
    }
    setData((prev) =>
      prev.map((d) => (d.id === itemId ? { ...d, assignedMembers: members } : d))
    );
    showToast(`✓ Updated team members for ${itemId}`);
  };

  const value = {
    userContext,
    isCreator,
    loading,
    data,
    setData,
    refreshData,
    toastMessage,
    showToast,
    handleAddPDCA,
    handleUpdatePDCA,
    handleDeletePDCA,
    handleSaveMembers,
    selectedPlant,
    setSelectedPlant
  };
  return <PDCAContext.Provider value={value}>{children}</PDCAContext.Provider>;
}

export function usePDCA() {
  const context = useContext(PDCAContext);
  if (!context) {
    throw new Error('usePDCA must be used within a PDCAProvider');
  }
  return context;
}
