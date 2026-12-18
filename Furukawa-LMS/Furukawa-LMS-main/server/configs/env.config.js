import { config } from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

config({ path: path.resolve(__dirname, "../.env") });

// The fallback secrets below are in the source code, so anyone with the code could sign a
// token for any user. Outside development they are refused: production must set its own.
const missingJwtSecrets = ["JWT_SECRET", "JWT_REFRESH_SECRET"].filter((name) => !process.env[name]);
if (missingJwtSecrets.length) {
    const message = `FATAL: ${missingJwtSecrets.join(" and ")} not defined. Check your .env file.`;
    if (process.env.NODE_ENV === "production") throw new Error(message);
    console.error(message);
}
if (process.env.JWT_SECRET && process.env.JWT_SECRET === process.env.JWT_REFRESH_SECRET) {
    // With one secret, a refresh token would also pass as an access token.
    console.error("WARNING: JWT_SECRET and JWT_REFRESH_SECRET are the same. Give each its own value.");
}

const ENV = {
    PORT: process.env.PORT || 3000,
    MONGO_URI: process.env.MONGO_URI,

    NODE_ENV: process.env.NODE_ENV || "development",
    JWT_ACCESS_SECRET: process.env.JWT_SECRET || "supersecretjwtkeyforfurukawaminda2026!",
    JWT_ACCESS_EXPIRES_IN: process.env.JWT_ACCESS_EXPIRES_IN || "15m",
    JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || "supersecretjwtrefreshkeyforfurukawaminda2026!",
    JWT_REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN || "7d",

    CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME,
    CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY,
    CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET,

    // Email configuration
    SMTP_USERNAME: process.env.SMTP_USERNAME,
    SMTP_PASSWORD: process.env.SMTP_PASSWORD,
    SMTP_HOST: process.env.SMTP_HOST || "smtp.office365.com",
    SMTP_PORT: process.env.SMTP_PORT || 587,

    // Database
    DB_HOST: process.env.DB_HOST || "sql12.freesqldatabase.com",
    DB_USER: process.env.DB_USER || "sql12814316",
    DB_PASSWORD: process.env.DB_PASSWORD || "kqZTqdmkn2",
    DB_NAME: process.env.DB_NAME || "sql12814316",
    DB_PORT: process.env.DB_PORT || 1433,

    // URLs
    FRONTEND_URL: process.env.FRONTEND_URL || "http://192.168.90.19:5174",
    ADMIN_URL: process.env.ADMIN_URL || "http://192.168.90.19:5174",

    BASE_URL: process.env.BASE_URL || "http://192.168.90.19:5174",
    APP_BASE_URL: process.env.APP_BASE_URL || "http://192.168.90.19:5174",

    // Audit logs (Recent Activity) older than this many days are deleted nightly and never
    // returned by GET /api/audits (see services/auditRetentionScheduler.js).
    AUDIT_RETENTION_DAYS: Math.max(parseInt(process.env.AUDIT_RETENTION_DAYS, 10) || 30, 1),

    // Spreadsheet storage. Changing either needs only a restart: the server converts
    // existing data to match on startup (see services/sheetStorageMaintenance.js).
    //
    // Store large workbooks gzipped (see utils/sheetCodec.js). On unless set to "false";
    // set it to "false" and restart before deploying a release from before this existed.
    SHEET_COMPRESSION_WRITE: process.env.SHEET_COMPRESSION_WRITE !== "false",
    // Let spreadsheet clients save changed cells as a patch instead of the whole
    // workbook (see utils/sheetWorkbook.js). Off unless set to "true".
    SHEET_PATCH_SAVE: process.env.SHEET_PATCH_SAVE === "true",
    // Have spreadsheet clients save by themselves a few seconds after an edit, instead
    // of only when Save is pressed. Needs SHEET_PATCH_SAVE. Off unless set to "true".
    SHEET_AUTOSAVE: process.env.SHEET_AUTOSAVE === "true",
    // Fold patches into the stored workbook on a worker thread, so the server keeps
    // answering requests meanwhile. On unless set to "false".
    SHEET_COMPACT_IN_WORKER: process.env.SHEET_COMPACT_IN_WORKER !== "false",
    // Answer "open this meeting" by passing the stored workbook through as text
    // instead of parsing and re-serialising it. Off unless set to "true".
    SHEET_RAW_OPEN: process.env.SHEET_RAW_OPEN === "true",
    // Live co-editing: tell everyone who has a meeting open about each save as it
    // happens. Needs SHEET_PATCH_SAVE. Off unless set to "true".
    SHEET_LIVE_SYNC: process.env.SHEET_LIVE_SYNC === "true",
    // Refuse socket logins that don't carry a valid access token. Off unless set to
    // "true": with it off, a socket without a token still gets the general
    // notifications it always did, but can never join a meeting's live editing.
    SOCKET_AUTH_REQUIRED: process.env.SOCKET_AUTH_REQUIRED === "true",

    // Largest JSON (or form) body any route accepts, and the larger allowance for the
    // spreadsheet save routes, where a whole workbook is one body. Both take the
    // formats express does ("50mb", "1gb"). See middlewares/bodyLimits.middleware.js.
    JSON_BODY_LIMIT: process.env.JSON_BODY_LIMIT || "100mb",
    SHEET_BODY_LIMIT: process.env.SHEET_BODY_LIMIT || "1gb",
    // Largest video file a spreadsheet takes (in bytes). Videos are uploaded as
    // files and the sheet keeps only their URL; see middlewares/sheetMedia.middleware.js.
    SHEET_VIDEO_MAX_BYTES: Number(process.env.SHEET_VIDEO_MAX_BYTES) || 200 * 1024 * 1024,

    INSTRUCTOR_URL: process.env.INSTRUCTOR_URL,
    STUDENT_URL: process.env.STUDENT_URL,
    SUPERADMIN_URL: process.env.SUPERADMIN_URL,
};

export default ENV;