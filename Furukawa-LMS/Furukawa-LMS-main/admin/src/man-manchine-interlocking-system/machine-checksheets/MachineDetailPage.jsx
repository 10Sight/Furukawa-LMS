import React from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import OperationalChecksheets from './shared/OperationalChecksheets';
import GujratEmptyCncPage from './units/c&c/GujratEmptyCncPage';
import { getMachineModel } from '../utils/machineModels';
import { useAuth } from '../context/AuthContext';

export default function MachineDetailPage() {
  const { unit, operationalUnit, machineId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { activeSession, logout } = useAuth();

  const currentUnit = unit || 'Bawal';
  const currentOpUnit = operationalUnit || 'CNC';

  if (currentUnit.toLowerCase() === 'gujrat' && (currentOpUnit.toUpperCase() === 'CNC' || currentOpUnit.toUpperCase() === 'C&C')) {
    return <GujratEmptyCncPage />;
  }

  const path = (location.pathname || '').toLowerCase();
  let defaultMachine = 'TRD_411F';
  if (path.includes('g448') || path.includes('g_448')) {
    defaultMachine = 'G448';
  } else if (path.includes('g252') || path.includes('g_252')) {
    defaultMachine = 'G252';
  } else if (path.includes('g253') || path.includes('g_253')) {
    defaultMachine = 'G253';
  } else if (/\/ja[mn](\/|$)/.test(path)) {
    defaultMachine = 'JAM';
  } else if (path.includes('trd301')) {
    defaultMachine = 'TRD_301';
  } else if (path.includes('alpha355')) {
    defaultMachine = 'Alpha_355';
  }
  const rawMachineId = machineId || defaultMachine;
  const decodedMachineId = decodeURIComponent(rawMachineId);

  // Parse machine id number & model
  const cleanId = decodedMachineId.trim().toUpperCase().replace(/[-_\s]/g, '');
  let idNum = 1;
  let modelName = '';
  let machineName = '';
  let activeProcess = 'Auto Crimping';

  const isJointCrimping =
    cleanId === 'JCR' ||
    cleanId.startsWith('JCR') ||
    cleanId.includes('JOINTCRIMPING') ||
    (path && path.toLowerCase().includes('jointcrimping'));

  const isManualCrimping =
    cleanId === 'MCR' ||
    cleanId.startsWith('MCR') ||
    cleanId.includes('MANUALCRIMPING') ||
    (path && path.toLowerCase().includes('manualcrimping'));

  const isResistanceWelding =
    decodedMachineId.includes('R/SW') ||
    cleanId.includes('RSW') ||
    decodedMachineId.startsWith('R/SW') ||
    decodedMachineId.startsWith('RSW');

  if (isJointCrimping) {
    idNum = 1;
    machineName = 'JCR 01';
    modelName = 'JCR-01';
    activeProcess = 'Joint Crimping';
  } else if (isManualCrimping) {
    idNum = 1;
    machineName = 'MCR';
    modelName = 'Mecal-05';
    activeProcess = 'Manual Crimping';
  } else if (isResistanceWelding) {
    const numMatch = decodedMachineId.match(/\d+/);
    idNum = numMatch ? Number(numMatch[0]) : 1;
    machineName = `R/SW ${String(idNum).padStart(2, '0')}`;
    modelName = `Machine ${idNum}`;
    activeProcess = 'Resistance Welding';
  } else if (rawMachineId.startsWith('C&C')) {
    const numMatch = rawMachineId.match(/\d+/);
    idNum = numMatch ? Number(numMatch[0]) : 1;
    machineName = `C&C ${String(idNum).padStart(2, '0')}`;
    modelName = getMachineModel(idNum);
  } else if (cleanId.includes('G448')) {
    idNum = 26;
    machineName = 'C&C 26';
    modelName = 'G_448';
  } else if (cleanId.includes('G252')) {
    idNum = 20;
    machineName = 'C&C 20';
    modelName = 'G_252';
  } else if (cleanId.includes('G253')) {
    idNum = 2;
    machineName = 'C&C 02';
    modelName = 'G_253';
  } else if (cleanId === 'JAM' || cleanId === 'JAN') {
    idNum = 25;
    machineName = 'C&C 25';
    modelName = 'JAM';
  } else if (cleanId.includes('TRD411F') || cleanId.includes('TRD411')) {
    idNum = 14;
    machineName = 'C&C 14';
    modelName = 'TRD_411F';
  } else if (cleanId.includes('TRD301')) {
    idNum = 5;
    machineName = 'C&C 05';
    modelName = 'TRD_301';
  } else if (cleanId.includes('ALPHA355')) {
    idNum = 1;
    machineName = 'C&C 01';
    modelName = 'Alpha_355';
  } else {
    const numMatch = rawMachineId.match(/\d+/);
    idNum = numMatch ? Number(numMatch[0]) : 1;
    machineName = `C&C ${String(idNum).padStart(2, '0')}`;
    modelName = getMachineModel(idNum);
  }

  const selectedMachine = {
    id: idNum,
    name: machineName,
    model: modelName,
    process: activeProcess
  };

  const handleSelectChecksheet = (csName) => {
    const machineSlug = machineName.includes('/') ? machineName.replace(/\//g, '-') : machineName;
    navigate(`/cms/man-machine-interlink/${currentUnit}/${currentOpUnit}/${machineSlug}/${encodeURIComponent(csName)}`);
  };

  const handleBack = () => {
    navigate(`/cms/man-machine-interlink/${currentUnit}/${currentOpUnit}`, {
      state: { activeProcess }
    });
  };

  const handleLogout = () => {
    logout();
    navigate(`/cms/man-machine-interlink/${currentUnit}/${currentOpUnit}`, {
      state: { activeProcess }
    });
  };

  return (
    <div className="flex flex-col gap-5 w-full">
      <OperationalChecksheets
        selectedMachine={selectedMachine}
        machineModel={modelName}
        activeTab={activeProcess}
        selectedUnitLocation={currentUnit}
        activeSession={activeSession}
        onSelectChecksheet={handleSelectChecksheet}
        onLogout={handleLogout}
        onBack={handleBack}
      />
    </div>
  );
}
