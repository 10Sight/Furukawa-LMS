import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import compression from "compression";
import cors from "cors";
import cookieParser from "cookie-parser";
import ENV from "./configs/env.config.js";
import logger from "./logger/winston.logger.js";
import connectDB, { getPoolStatus, poolPromise } from "./db/connectDB.js";
import path from "path";
import fs from "fs";
import socketIOService from "./utils/socketIO.js";
import { jsonBody, urlencodedBody } from "./middlewares/bodyLimits.middleware.js";
import { initSheetLiveSync, registerSheetSocketHandlers, isMeetingRoom } from "./services/sheetLiveSync.js";
import { monitorEventLoopDelay } from "perf_hooks";

// import morganMiddleware from "./logger/morgan.logger.js";
// Routes
import authRoutes from "./routes/auth.route.js";
import userRoutes from "./routes/user.routes.js";
import designationRoutes from "./routes/designation.routes.js";
import courseRoutes from "./routes/course.routes.js";
import quizRoutes from "./routes/quiz.routes.js";
import attemptedQuizRoutes from "./routes/attemptedQuiz.routes.js";
import progressRoutes from "./routes/progress.routes.js";
import assignmentRoutes from "./routes/assignment.routes.js";
import submissionRoutes from "./routes/submission.routes.js";
import certificateRoutes from "./routes/certificate.routes.js";
import certificateTemplateRoutes from "./routes/certificateTemplate.routes.js";
import departmentRoutes from "./routes/department.routes.js";
import enrollmentRoutes from "./routes/enrollment.routes.js";
import auditRoutes from "./routes/audit.routes.js";
import resourceRoutes from "./routes/resource.routes.js";
import moduleRoutes from "./routes/module.routes.js";
import uploadRoutes from "./routes/upload.routes.js";
import lessonRoutes from "./routes/lesson.routes.js";
import analyticsRoutes from "./routes/analytics.routes.js";
import instructorRoutes from "./routes/instructor.routes.js";
import systemSettingsRoutes from "./routes/systemSettings.routes.js";
import dataManagementRoutes from "./routes/dataManagement.routes.js";
import bulkOperationsRoutes from "./routes/bulkOperations.routes.js";
import rolesPermissionsRoutes from "./routes/rolesPermissions.routes.js";
import moduleTimelineRoutes from "./routes/moduleTimeline.routes.js";
import exportRoutes from "./routes/export.routes.js";
import courseLevelConfigRoutes from "./routes/courseLevelConfig.routes.js";
import languageRoutes from "./routes/language.routes.js";
import onJobTrainingRoutes from "./routes/onJobTraining.routes.js";
import importRoutes from "./routes/import.route.js";
import requirementRoutes from "./routes/requirement.routes.js";
import lineRequirementRoutes from "./routes/lineRequirement.routes.js";
import dashboardRoutes from "./routes/dashboard.routes.js";
import privilegeRoutes from "./routes/privilegeroutes.js";
import reportRoutes from "./routes/report.routes.js";
import sectionHeadRoutes from "./routes/sectionHead.routes.js";
import manMachineInterlinkRoutes from "./man-manchine-interlocking-system/index.js";

import sectionRoutes from "./routes/section.routes.js";
import subSectionRoutes from "./routes/subSection.routes.js";
import dailyMeetingConfigRoutes from "./routes/dailyMeetingConfig.routes.js";
import dailyMeetingSheetRoutes from "./routes/dailyMeetingSheet.routes.js";
import dailyMorningMeetingRoutes from "./routes/dailyMorningMeeting.routes.js";
import monthlyReportFolderRoutes from "./routes/monthlyReportFolder.routes.js";
import monthlyReportRecordRoutes from "./routes/monthlyReportRecord.routes.js";
import monthlyReportConfigRoutes from "./routes/monthlyReportConfig.routes.js";
import dailyManpowerReportRoutes from "./routes/dailyManpowerReport.routes.js";
import itAccessControlRoutes from "./routes/itAccessControl.routes.js";
import OnJobTraining from "./models/onJobTraining.model.js"; // Initialize table
import User from "./models/auth.model.js";
import timelineScheduler from "./services/timelineScheduler.js";
import departmentStatusScheduler from "./services/departmentStatusScheduler.js";
import reportScheduler from "./services/reportScheduler.js";
import handoverNotificationScheduler from "./services/handoverNotificationScheduler.js";
import sixteenDayMonitoringScheduler from "./services/sixteenDayMonitoringScheduler.js";
import leftRequestNotificationScheduler from "./services/leftRequestNotificationScheduler.js";
import sixteenDayEligibilityScheduler from "./services/sixteenDayEligibilityScheduler.js";
import planNotificationScheduler from "./services/planNotificationScheduler.js";
import headcountReportScheduler from "./services/headcountReportScheduler.js";
import DojoStageHistory from "./models/dojoStagHistory.model.js";
import dojoStageHistoryScheduler from "./services/dojoStageHistoryScheduler.js";
import sheetStorageMaintenance from "./services/sheetStorageMaintenance.js";
import auditRetentionScheduler from "./services/auditRetentionScheduler.js";
import dailyHrMeetingScheduler from "./services/dailyHrMeetingScheduler.js";
import operatorObservanceRoutes from "./routes/operatorObservance.routes.js";
import daily5MRoutes from "./routes/daily5M.routes.js";
import dailyProductionReportRoutes from "./routes/dailyProductionReport.routes.js";
import sixteenDayMonitoringRoutes from "./routes/sixteenDayMonitoring.routes.js";
import leftRequestRoutes from "./routes/leftRequest.routes.js";
import threeDayMonitoringRoutes from "./routes/threeDayMonitoring.routes.js";
import tenCycleSheetRoutes from "./routes/tenCycleSheet.routes.js";
import reportClubRoutes from "./routes/reportClub.routes.js";
import menteeFeedbackRoutes from "./routes/menteeFeedback.routes.js";
import learningComparisonRoutes from "./routes/learningComparison.routes.js";
import evaluationTestRoutes from "./routes/evaluationTest.routes.js";
import adminHomeRoutes from "./routes/adminHome.routes.js";
import abnormalConditionRoutes from "./routes/abnormalCondition.routes.js";
import contractorRoutes from "./routes/contractor.routes.js";
import unitRoutes from "./routes/unit.routes.js";
import Unit from "./models/unit.model.js";
import { ensureUserUnits, ensureUnitLinks } from "./db/unitMigration.js";
import revisionRecordRoutes from "./routes/revisionRecord.routes.js";
import pdcaRoutes from "./routes/pdca/pdca.routes.js";
import suggestionChecksheetRoutes from "./routes/suggestionChecksheet/suggestionChecksheet.routes.js";
import lpaRoutes from "./routes/lpa/lpa.routes.js";
import costSavingRoutes from "./routes/costSaving.routes.js";
import requisitionRoutes from "./routes/requisition/requisition.routes.js";
import ptmRoutes from "./routes/ptm/ptmRoutes.js";
import sheetRoutes from "./routes/ptm/sheetRoutes.js";
import apqpRoutes from "./routes/ptm/apqpRoutes.js";
import processAuditRoutes from "./routes/processAudit/processAudit.routes.js";
import ptmAuthRoutes from "./routes/ptm/authRoutes.js";
import PTMModel from "./models/ptm/ptm.model.js";
import PDCAModel from "./models/pdca/pdca.model.js";
import LpaRecord from "./models/lpa/lpaRecord.model.js";
import SuggestionChecksheetModel from "./models/suggestionChecksheet/suggestionChecksheet.model.js";
import RevisionRecord from "./models/revisionRecord.model.js";
import RevisionHistory from "./models/revisionHistory.model.js";
// import cleanupOldFiles from './scripts/cleanup.js';

import machineRoutes from "./routes/machine.routes.js";
import lineRoutes from "./routes/line.routes.js";
import sectionRoutesModel from "./models/section.model.js";
import skillMatrixRoutes from "./routes/skillMatrix.route.js";
import emailConfigurationRoutes from "./routes/emailConfiguration.routes.js";
import Machine from "./models/machine.model.js";
import Line from "./models/line.model.js";
import SkillMatrix from "./models/skillMatrix.model.js";
import SystemSettings from "./models/systemSettings.model.js";
import SkillMatrixConfig from "./models/skillMatrixConfig.model.js";
import SkillMatrixEvaluation from "./models/skillMatrixEvaluation.model.js";
import MonitoringConfig from "./models/monitoringConfig.model.js";
import Resource from "./models/resource.model.js";
import Certificate from "./models/certificate.model.js";
import HandoverSheet from "./models/handoverSheet.model.js";
import attendanceRoutes from "./routes/attendance.routes.js";
import multiSkillingPlanRoutes from "./routes/multiSkillingPlan.routes.js";
import skillUpgradationPlanRoutes from "./routes/skillUpgradationPlan.routes.js";
import HeadcountReport from "./models/headcountReport.model.js";
import HandoverSheetConfig from "./models/handoverSheetConfig.model.js";
import MultiSkillingPlanConfig from "./models/multiSkillingPlanConfig.model.js";
import SkillUpgradationPlan from "./models/skillUpgradationPlan.model.js";
import SkillUpgradationPlanConfig from "./models/skillUpgradationPlanConfig.model.js";
import SkillMatrixDashboardConfig from "./models/skillMatrixDashboardConfig.model.js";
import Requirement from "./models/requirement.model.js";
import SubSection from "./models/subSection.model.js";
import SectionHead from "./models/sectionHead.model.js";

import LineRequirement from "./models/lineRequirement.model.js";
import LineRequirementHistory from "./models/lineRequirementHistory.model.js";
import ReportClub from "./models/reportClub.model.js";
import UserHierarchySnapshot from "./models/userHierarchySnapshot.model.js";
import MenteeFeedback from "./models/menteeFeedback.model.js";
import Course from "./models/course.model.js";
import Quiz from "./models/quiz.model.js";
import EvaluationTest from "./models/evaluationTest.model.js";
import EvaluationTestAttempt from "./models/evaluationTestAttempt.model.js";

const app = express();
const allowedOrigins = [
    "http://192.168.90.19:5174",
    "https://192.168.90.19",
    "http://31.97.229.146",
    "http://31.97.229.146:5174",
    ENV.FRONTEND_URL,
    ENV.ADMIN_URL
];
// Matches localhost/127.0.0.1 and any private LAN address (10.x, 172.16-31.x, 192.168.x) on any port,
// so the app is reachable from other devices on the same network (e.g. shared OJT links) without
// having to hardcode every machine's IP.
const LAN_ORIGIN_REGEX = /^https?:\/\/(localhost|127\.0\.0\.1|10(?:\.\d{1,3}){3}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2}|192\.168(?:\.\d{1,3}){2})(?::\d+)?$/;
const isAllowedOrigin = (origin) => {
    if (!origin) return true;
    if (allowedOrigins.includes(origin)) return true;
    return LAN_ORIGIN_REGEX.test(origin);
};
const server = createServer(app);
// Large (up to 10 GB) uploads/downloads over slow connections can take a long time to
// complete; the defaults (2min timeout, 5s keep-alive) would otherwise kill the connection
// mid-transfer. headersTimeout must stay above keepAliveTimeout per Node's requirements.
server.timeout = 60 * 60 * 1000; // 1 hour
server.keepAliveTimeout = 60 * 60 * 1000; // 1 hour
server.headersTimeout = 60 * 60 * 1000 + 1000; // slightly above keepAliveTimeout
const io = new Server(server, {
    cors: {
        origin: (origin, callback) => {
            if (isAllowedOrigin(origin)) return callback(null, true);
            return callback(new Error(`Socket CORS blocked for origin: ${origin}`));
        },
        credentials: true,
        methods: ["GET", "POST"]
    }
});

// CORS with caching for preflight
const corsOptions = {
    origin: (origin, callback) => {
        if (isAllowedOrigin(origin)) return callback(null, true);
        return callback(new Error(`HTTP CORS blocked for origin: ${origin}`));
    },
    credentials: true,
    optionsSuccessStatus: 200, // For legacy browser support
    maxAge: 86400, // Cache preflight for 24 hours
};
app.use(cors(corsOptions));

// Performance optimizations (skip SSE streams so events flush immediately)
app.use(compression({
    filter: (req, res) => {
        if (req.headers.accept?.includes("text/event-stream") || req.path.endsWith("/stream")) {
            return false;
        }
        return compression.filter(req, res);
    },
})); // Enable gzip/deflate compression

// Body parsing middleware. Cookies first: the size a JSON body may have depends on
// whether the request carries a valid access token (see bodyLimits.middleware.js).
app.use(cookieParser());
app.use(jsonBody);
app.use(urlencodedBody);



// Serve static files from uploads directory
const uploadPath = path.join(process.cwd(), "uploads");
if (!fs.existsSync(uploadPath)) {
    fs.mkdirSync(uploadPath, { recursive: true });
}
app.use("/uploads", express.static(uploadPath, {
    setHeaders: (res, filePath) => {
        const ext = path.extname(filePath).toLowerCase();

        // Map extensions to content types
        const typeMap = {
            '.pdf': 'application/pdf',
            '.mp4': 'video/mp4',
            '.webm': 'video/webm',
            '.ogg': 'video/ogg',
            '.jpg': 'image/jpeg',
            '.jpeg': 'image/jpeg',
            '.png': 'image/png',
            '.gif': 'image/gif',
            '.txt': 'text/plain',
            '.mp3': 'audio/mpeg'
        };

        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');

        if (typeMap[ext]) {
            res.setHeader('Content-Type', typeMap[ext]);
            res.setHeader('Content-Disposition', 'inline');
            res.setHeader('Cache-Control', 'public, max-age=3600');
        }
    }
}));


// Security headers
app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    next();
});

// GLOBAL DEBUG LOGGER - TOP OF STACK (disabled in production unless DEBUG_HTTP=true)
app.use((req, res, next) => {
    if ((ENV.NODE_ENV !== "production" || process.env.DEBUG_HTTP === "true") && req.url.startsWith('/api')) {
        console.log(`[DEBUG] API Request: ${req.method} ${req.url} - Query: ${JSON.stringify(req.query)}`);
        logger.info(`[DEBUG] API Request: ${req.method} ${req.url} - Query: ${JSON.stringify(req.query)}`);
    }
    next();
});

const PORT = ENV.PORT;

app.get("/", (req, res) => {
    res.send("This is Backend");
});

// Health check endpoint. Answers 503 when the database can't be reached, so a monitor
// can tell "the process is up" from "the app is usable".
const eventLoopDelay = monitorEventLoopDelay({ resolution: 20 });
eventLoopDelay.enable();
const DB_PING_TIMEOUT_MS = 5000;
const pingDatabase = async () => {
    const startedAt = Date.now();
    let timer;
    try {
        await Promise.race([
            (async () => { await (await poolPromise).request().query("SELECT 1 AS ok"); })(),
            new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("timed out")), DB_PING_TIMEOUT_MS); })
        ]);
        return { ok: true, pingMs: Date.now() - startedAt };
    } catch (error) {
        return { ok: false, pingMs: Date.now() - startedAt, error: error.message };
    } finally {
        clearTimeout(timer);
    }
};
const toMb = (bytes) => Math.round(bytes / 1048576);
app.get("/api/health", async (req, res) => {
    const [ping, pools] = await Promise.all([pingDatabase(), getPoolStatus()]);
    const memory = process.memoryUsage();
    // The histogram counts in nanoseconds and covers the time since the last call.
    const loop = { meanMs: +(eventLoopDelay.mean / 1e6).toFixed(1), maxMs: +(eventLoopDelay.max / 1e6).toFixed(1) };
    eventLoopDelay.reset();
    res.status(ping.ok ? 200 : 503).json({
        status: ping.ok ? "OK" : "DEGRADED",
        message: ping.ok ? "Server is running" : "Database is not reachable",
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        db: { ...pools, ...ping },
        memory: { rssMb: toMb(memory.rss), heapUsedMb: toMb(memory.heapUsed), heapTotalMb: toMb(memory.heapTotal), externalMb: toMb(memory.external) },
        eventLoopDelay: loop
    });
});

app.use("/api/v1/auth/", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/designations", designationRoutes);
app.use("/api/courses", courseRoutes);
app.use("/api/quizzes", quizRoutes);
app.use("/api/attempts", attemptedQuizRoutes);
app.use("/api/progress", progressRoutes);
app.use("/api/assignments", assignmentRoutes);
app.use("/api/submissions", submissionRoutes);
app.use("/api/certificates", certificateRoutes);
app.use("/api/certificate-templates", certificateTemplateRoutes);
app.use("/api/attendance", attendanceRoutes);

// Test route to verify server is reachable at this path
app.get("/api/test-departments", (req, res) => {
    res.send("Departments API is reachable");
});

app.use("/api/departments", (req, res, next) => {
    next();
}, departmentRoutes);
app.use("/api/enrollments", enrollmentRoutes);
app.use("/api/audits", auditRoutes);
app.use("/api/email-configurations", emailConfigurationRoutes);
// Mount lesson routes before modules to ensure /api/modules/:moduleId/lessons resolves correctly
app.use("/api", lessonRoutes);
// Also mount lesson routes at /api/lessons for backward compatibility
app.use("/api/lessons", lessonRoutes);
app.use("/api/modules", moduleRoutes);
app.use("/api/resources", resourceRoutes);
app.use("/api/upload", uploadRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/instructor", instructorRoutes);
app.use("/system/settings", systemSettingsRoutes);
app.use("/api/data-management", dataManagementRoutes);
app.use("/api/bulk-operations", bulkOperationsRoutes);
app.use("/api/roles-permissions", rolesPermissionsRoutes);
app.use("/api/module-timelines", moduleTimelineRoutes);
app.use("/api/exports", exportRoutes);
app.use("/api/course-level-config", courseLevelConfigRoutes);
app.use("/api/languages", languageRoutes);
app.use("/api/on-job-training", onJobTrainingRoutes);

app.use("/api/machines", machineRoutes);
app.use("/api/man-machine-interlink", manMachineInterlinkRoutes);
app.use("/api/lines", lineRoutes);
app.use("/api/skill-matrix", skillMatrixRoutes);
app.use("/api/multi-skilling-plan", multiSkillingPlanRoutes);
app.use("/api/skill-upgradation-plan", skillUpgradationPlanRoutes);
app.use("/api/import", importRoutes);
app.use("/api/requirements", requirementRoutes);
app.use("/api/line-requirements", lineRequirementRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/privileges", privilegeRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/operator-observance", operatorObservanceRoutes);
app.use("/api/daily-5m", daily5MRoutes);
app.use("/api/daily-production-report", dailyProductionReportRoutes);
app.use("/api/v1/daily-production-report", dailyProductionReportRoutes);
app.use("/api/sixteen-day-monitoring", sixteenDayMonitoringRoutes);
app.use("/api/left-requests", leftRequestRoutes);
app.use("/api/three-day-monitoring", threeDayMonitoringRoutes);
app.use("/api/ten-cycle-sheets", tenCycleSheetRoutes);
app.use("/api/section-heads", sectionHeadRoutes);

app.use("/api/sections", sectionRoutes);
app.use("/api/sub-sections", subSectionRoutes);
app.use("/api/daily-meeting-configs", dailyMeetingConfigRoutes);
app.use("/api/daily-meeting-sheets", dailyMeetingSheetRoutes);
app.use("/api/daily-morning-meetings", dailyMorningMeetingRoutes);
app.use("/api/monthly-report-folders", monthlyReportFolderRoutes);
app.use("/api/monthly-report-records", monthlyReportRecordRoutes);
app.use("/api/monthly-report-configs", monthlyReportConfigRoutes);
app.use("/api/v1/daily-manpower-report", dailyManpowerReportRoutes);
app.use("/api/v1/it-access-control", itAccessControlRoutes);
app.use("/api/report-clubs", reportClubRoutes);
app.use("/api/mentee-feedback", menteeFeedbackRoutes);
app.use("/api/learning-comparisons", learningComparisonRoutes);
app.use("/api/evaluation-tests", evaluationTestRoutes);
app.use("/api/admin-home", adminHomeRoutes);
app.use("/api/abnormal-conditions", abnormalConditionRoutes);
app.use("/api/contractors", contractorRoutes);
app.use("/api/units", unitRoutes);
app.use("/api/revision-records", revisionRecordRoutes);
app.use("/api/v1/pdca", pdcaRoutes);
app.use("/api/pdca", pdcaRoutes);
app.use("/api/v1/suggestion-checksheet", suggestionChecksheetRoutes);
app.use("/api/suggestion-checksheet", suggestionChecksheetRoutes);
app.use("/api/v1/lpa", lpaRoutes);
app.use("/api/lpa", lpaRoutes);
app.use("/api/v1/cost-saving", costSavingRoutes);
app.use("/api/cost-saving", costSavingRoutes);
app.use("/api/requisition", requisitionRoutes);
app.use("/api/ptm/auth", ptmAuthRoutes);
app.use("/api/ptm-auth", ptmAuthRoutes);
app.use("/api/ptm", ptmRoutes);
app.use("/api/sheets", sheetRoutes);
app.use("/api/apqp", apqpRoutes);
app.use("/api/process-audit", processAuditRoutes);


// Initialize Socket.IO service
socketIOService.initialize(io);
// Works out who each socket belongs to from its access token (socket.data.user).
initSheetLiveSync(io);

// Socket.IO connection handling
io.on('connection', (socket) => {
    logger.info(`User connected: ${socket.id}`);

    // Handle user authentication and room joining
    // A socket whose connection carried a valid access token is who the token says it
    // is, whatever the message claims. Only a socket without one is taken at its word,
    // as before, and only while SOCKET_AUTH_REQUIRED is off (it can't connect otherwise).
    const verifiedUser = socket.data.user;
    registerSheetSocketHandlers(socket);

    socket.on('authenticate', (userData = {}) => {
        if (verifiedUser) {
            userData = {
                ...userData,
                userId: verifiedUser.id,
                role: verifiedUser.role,
                name: verifiedUser.fullName || verifiedUser.userName || userData.name
            };
        }
        socket.userId = userData.userId;
        socket.userRole = userData.role;
        socket.userName = userData.name;

        // Auto-join user to their departments/courses
        if (userData.departments && Array.isArray(userData.departments)) {
            userData.departments.forEach(departmentId => {
                socket.join(`department-${departmentId}`);
                logger.info(`User ${userData.name} joined department room: department-${departmentId}`);
            });
        }

        // Join user-specific room for direct notifications
        socket.join(`user-${userData.userId}`);

        // Notify user of successful connection
        socket.emit('authenticated', {
            message: 'Successfully connected to real-time notifications',
            connectedUsers: socketIOService.getConnectedUsersCount()
        });
    });

    // LPA / PDCA Sheet live row synchronization rooms
    socket.on('pdca:join-sheet', ({ sheetId } = {}) => {
        const cleanId = String(sheetId || '').trim();
        if (!cleanId) return;
        socket.join(`pdca-sheet:${cleanId}`);
    });

    socket.on('pdca:leave-sheet', ({ sheetId } = {}) => {
        const cleanId = String(sheetId || '').trim();
        if (!cleanId) return;
        socket.leave(`pdca-sheet:${cleanId}`);
    });

    // Handle manual room joining
    socket.on('join-room', (roomId) => {
        // A meeting's live-editing room is joined through sheet:join, which checks the
        // user may read meetings. It can't be entered by name.
        if (isMeetingRoom(roomId)) return;
        socket.join(roomId);
        logger.info(`User ${socket.id} joined room: ${roomId}`);
        socket.to(roomId).emit('user-joined', {
            userId: socket.userId,
            userName: socket.userName,
            roomId
        });
    });

    // Handle leaving rooms
    socket.on('leave-room', (roomId) => {
        socket.leave(roomId);
        logger.info(`User ${socket.id} left room: ${roomId}`);
        socket.to(roomId).emit('user-left', {
            userId: socket.userId,
            userName: socket.userName,
            roomId
        });
    });

    // Handle quiz events
    socket.on('quiz-started', (data) => {
        socketIOService.notifyQuizStarted(data.departmentId, data.quizData);
    });

    socket.on('quiz-submitted', (data) => {
        socketIOService.notifyQuizSubmitted(data.departmentId, {
            ...data.submissionData,
            studentName: socket.userName
        });
    });

    // Handle assignment events
    socket.on('assignment-created', (data) => {
        socketIOService.notifyAssignmentCreated(data.departmentId, data.assignmentData);
    });

    socket.on('assignment-submitted', (data) => {
        socketIOService.notifyAssignmentSubmitted(data.departmentId, {
            ...data.submissionData,
            studentName: socket.userName
        });
    });

    // Handle general notifications
    socket.on('send-notification', (data) => {
        socketIOService.emitToRoom(data.targetRoom, 'notification', {
            message: data.message,
            type: data.type,
            timestamp: new Date(),
            from: socket.userName || data.from
        });
    });

    // Handle typing indicators (for chat features)
    socket.on('typing', (data) => {
        socket.to(data.roomId).emit('user-typing', {
            userId: socket.userId,
            userName: socket.userName,
            roomId: data.roomId
        });
    });

    socket.on('stop-typing', (data) => {
        socket.to(data.roomId).emit('user-stopped-typing', {
            userId: socket.userId,
            userName: socket.userName,
            roomId: data.roomId
        });
    });

    // Handle disconnection
    socket.on('disconnect', () => {
        logger.info(`User disconnected: ${socket.id} (${socket.userName || 'Unknown'})`);
    });
});

// Make io and socketIOService accessible to other parts of the application
app.set('socketio', io);
app.set('socketIOService', socketIOService);

// Global Error Handler (must be after all routes)
app.use((err, req, res, next) => {

    // Default error values
    let statusCode = err.statuscode || err.status || 500;
    let message = err.message || 'Internal Server Error';
    let success = false;

    // Handle specific error types
    if (err.name === 'ValidationError') {
        statusCode = 400;
        message = Object.values(err.errors).map(e => e.message).join(', ');
    } else if (err.code === 'ER_DUP_ENTRY') { // MySQL Duplicate Entry
        statusCode = 400;
        message = 'Duplicate field value';
    } else if (err.code === 'ER_NO_REFERENCED_ROW_2' || err.code === 'ER_NO_REFERENCED_ROW') { // MySQL FK Constraint
        statusCode = 400;
        message = 'Invalid reference (Foreign Key)';
    }

    // Send JSON error response
    res.status(statusCode).json({
        success,
        message,
        ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
    });
});
app.use('/api', (req, res) => {
    res.status(404).json({
        success: false,
        message: `API route ${req.originalUrl} not found`
    });
});

const startServer = async () => {
    try {
        // Validate DB Connection
        await connectDB();

        const pool = await poolPromise;
        if (pool) {
            // Initialize the users table first and fully await it: its migrations/backfills/index
            // creation touch `users` heavily, and letting it run unawaited alongside the later
            // hierarchy/snapshot inits below (which also hit `users`) caused lock-contention timeouts.
            await User.init();
            // Units next, still before accepting requests: verifyJWT reads users.unitId and the
            // in-memory unit registry. A failure here is logged, not fatal; requests then behave
            // as before units existed (no user has a unit, nothing is filtered).
            try {
                await Unit.init();
                await ensureUserUnits();
            } catch (error) {
                logger.error("Units initialization failed:", error);
            }
        } else {
            logger.warn("MSSQL database not connected — skipping initial user migrations.");
        }

        server.listen(PORT, "0.0.0.0", () => {
            logger.info(`Server with Socket.IO running at http://localhost:${PORT}`);
        });

        // Every other table/migration init, plus the schedulers, run in the background after
        // the server is already accepting connections — only the users table blocks startup.
        // NOTE: routes touching these tables can 404/error until this chain finishes.
        (async () => {
            try {
                if (!pool) {
                    logger.warn("MSSQL database not connected — skipping background table migrations and schedulers until DB is online.");
                    return;
                }
                // Initialize Core Tables
                await HandoverSheet.init();
                await Requirement.init();
                await SectionHead.init();

                await HeadcountReport.init();
                await import("./models/skillMatrixConfig.model.js").then(m => m.SkillMatrixConfig.init());
                await import("./models/skillMatrixEvaluation.model.js").then(m => m.SkillMatrixEvaluation.init());
                await MonitoringConfig.init();
                await HandoverSheetConfig.init();
                await MultiSkillingPlanConfig.init();
                await SkillUpgradationPlan.init();
                await SkillUpgradationPlanConfig.init();
                await SkillMatrixDashboardConfig.init();
                await Course.init();
                await Quiz.init();
                await EvaluationTest.init();
                await EvaluationTestAttempt.init();

                // Initialize Hierarchy in Order: Section -> Line -> SubSection -> Machine
                const Section = (await import("./models/section.model.js")).default;
                await Section.init();
                await Line.init();
                await SubSection.init();
                await Machine.init();

                await LineRequirement.init();
                await LineRequirementHistory.init();
                await RevisionRecord.init();
                await RevisionHistory.init();
                await ReportClub.init();
                await UserHierarchySnapshot.init();
                await MenteeFeedback.init();
                await import("./models/abnormalCondition.model.js").then(m => m.default.init());
                await import("./models/designationShutter.model.js").then(m => m.default.init());
                await DojoStageHistory.init();
                await LpaRecord.init().catch(err => logger.error("LPA table init error:", err));
                await SuggestionChecksheetModel.init().catch(err => logger.error("Suggestion Checksheet table init error:", err));
                await PTMModel.init().catch(err => logger.error("PTM MSSQL table init error:", err));
                await import("./models/costSaving.model.js").then(m => m.default.init()).catch(err => logger.error("Cost Saving table init error:", err));
                // Daily HR Meeting (Daily Manpower Report) tables
                await import("./models/dailyManpowerConfig.model.js").then(m => m.default.init()).catch(err => logger.error("Daily HR Meeting config table init error:", err));
                await import("./models/dailyManpowerManualEntry.model.js").then(m => m.default.init()).catch(err => logger.error("Daily HR Meeting manual entry table init error:", err));
                await import("./models/dailyHrMeetingDaily.model.js").then(m => m.default.init()).catch(err => logger.error("Daily HR Meeting daily table init error:", err));
                await import("./models/processAudit/processAudit.model.js").then(m => m.default.init()).catch(err => logger.error("Process Audit table init error:", err));
                await import("./models/requisition/requisitionTables.js").then(m => m.initRequisitionTables()).catch(err => logger.error("Requisition table init error:", err));
                await import("./models/requisition/machineLabTables.js").then(m => m.initMachineLabTables()).catch(err => logger.error("QA-LAB Machine Lab table init error:", err));

                // Unit links last: needs departments, contractors and the CMS tables to exist.
                await ensureUnitLinks().catch(err => logger.error("Unit links migration error:", err));

                // Initialize Schedulers only after every table/migration init above has completed, so
                // their cron ticks can never race a still-running migration for locks on the same tables.
                timelineScheduler.init();
                departmentStatusScheduler.init();
                reportScheduler.init();
                handoverNotificationScheduler.init();
                sixteenDayMonitoringScheduler.init();
                leftRequestNotificationScheduler.init();
                sixteenDayEligibilityScheduler.init();
                planNotificationScheduler.init();
                headcountReportScheduler.init();
                dojoStageHistoryScheduler.init();
                sheetStorageMaintenance.init();
                auditRetentionScheduler.init();
                dailyHrMeetingScheduler.init();

                // Deliberately no historical backfill here. dojo_stage_history should only ever hold
                // snapshots that were actually captured on (or very near) the date they're for — via
                // this scheduler going forward, and the write-path hooks for same-day edits. Manufacturing
                // "history" for dates before this feature existed produces fabricated data that doesn't
                // correspond to anything that was ever true, which is worse than just having no data.

                logger.info("Background table initialization complete — all tables and schedulers ready.");
            } catch (error) {
                logger.error("Background table initialization failed:", error);
            }
        })();

        // Graceful shutdown handling
        process.on('SIGINT', () => {
            timelineScheduler.stop();
            departmentStatusScheduler.stop();
            handoverNotificationScheduler.stop();
            sixteenDayMonitoringScheduler.stop();
            leftRequestNotificationScheduler.stop();
            sixteenDayEligibilityScheduler.stop();
            planNotificationScheduler.stop();
            headcountReportScheduler.stop();
            sheetStorageMaintenance.stop();
            auditRetentionScheduler.stop();
            dailyHrMeetingScheduler.stop();
            process.exit(0);
        });

        process.on('SIGTERM', () => {
            timelineScheduler.stop();
            departmentStatusScheduler.stop();
            handoverNotificationScheduler.stop();
            sixteenDayMonitoringScheduler.stop();
            leftRequestNotificationScheduler.stop();
            sixteenDayEligibilityScheduler.stop();
            planNotificationScheduler.stop();
            headcountReportScheduler.stop();
            sheetStorageMaintenance.stop();
            auditRetentionScheduler.stop();
            dailyHrMeetingScheduler.stop();
            process.exit(0);
        });

    } catch (error) {
        console.error("Failed to start server:", error);
        process.exit(1);
    }
};
startServer();
// cleanupOldFiles();
