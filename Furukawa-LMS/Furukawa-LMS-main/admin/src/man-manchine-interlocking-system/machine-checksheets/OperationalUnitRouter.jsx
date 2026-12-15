import React, { useEffect } from 'react';
import { useParams, Navigate } from 'react-router-dom';
import CnCLayout from './units/c&c/c&cLayout';
import AssemblyLayout from './units/assembly/assemblyLayout';
import SrcLayout from './units/src/srcLayout';
import Y2vLayout from './units/y2v/y2vLayout';
import Yy8Layout from './units/yy8/yy8Layout';

export default function OperationalUnitRouter() {
  const { operationalUnit, unit } = useParams();
  const normalized = operationalUnit ? operationalUnit.toUpperCase() : '';

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('cms-sidebar-hide', { detail: true }));
    return () => {
      window.dispatchEvent(new CustomEvent('cms-sidebar-hide', { detail: false }));
    };
  }, []);

  if (normalized === 'CNC' || normalized === 'C&C') {
    return <CnCLayout />;
  }

  if (normalized === 'ASSEMBLY') {
    return <AssemblyLayout />;
  }

  if (normalized === 'SRC') {
    if (String(unit || '').toLowerCase() === 'gujrat') {
      return <Navigate to={`/cms/man-machine-interlink/${unit}`} replace />;
    }
    return <SrcLayout />;
  }

  if (normalized === 'Y2V' || normalized === 'Y2V-LINE' || normalized === 'Y2V LINE') {
    if (String(unit || '').toLowerCase() !== 'gujrat') {
      return <Navigate to={`/cms/man-machine-interlink/${unit}`} replace />;
    }
    return <Y2vLayout />;
  }

  if (normalized === 'YY8' || normalized === 'YY8-LINE' || normalized === 'YY8 LINE') {
    return <Yy8Layout />;
  }

  return <Navigate to={`/cms/man-machine-interlink/${unit || 'Bawal'}`} replace />;
}
