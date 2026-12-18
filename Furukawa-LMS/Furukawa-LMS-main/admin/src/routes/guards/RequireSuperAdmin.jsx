import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useSelector } from "react-redux";
import { isSuperAdminUser } from "@/constants/navigation/pageRegistry.js";

/**
 * Only role === 'SUPERADMIN' gets through. ADMIN / isAdmin / custom roles are sent to
 * /access-denied. The API enforces the same rule (403), this just keeps the page out of reach.
 */
const RequireSuperAdmin = ({ children }) => {
    const { user } = useSelector((state) => state.auth);
    const location = useLocation();

    if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
    if (!isSuperAdminUser(user)) return <Navigate to="/access-denied" replace />;
    return children;
};

export default RequireSuperAdmin;
