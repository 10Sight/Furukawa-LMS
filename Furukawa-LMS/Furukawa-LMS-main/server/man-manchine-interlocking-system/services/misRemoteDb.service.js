import sql from "mssql";
import ENV from "../../configs/env.config.js";
import logger from "../../logger/winston.logger.js";

function readMisEnv() {
    return {
        host: process.env.MIS_DB_HOST || "192.168.90.12",
        port: Number.parseInt(process.env.MIS_DB_PORT || "50580", 10),
        instance: process.env.MIS_DB_INSTANCE || undefined,
        database: process.env.MIS_DB_NAME || "MINDA_BAWAL_2026",
        user: process.env.MIS_DB_USER || ENV.DB_USER,
        password: process.env.MIS_DB_PASSWORD || ENV.DB_PASSWORD,
    };
}

let misPool = null;
let connectingPromise = null;

function buildMisConfig() {
    const misEnv = readMisEnv();
    let server = misEnv.host;
    let instanceName = misEnv.instance;
    let port = Number.isFinite(misEnv.port) ? misEnv.port : 50580;

    if (server.includes("\\")) {
        const parts = server.split("\\");
        server = parts[0] || "192.168.90.12";
        instanceName = parts[1];
        port = undefined;
    }

    return {
        user: misEnv.user,
        password: misEnv.password,
        database: misEnv.database,
        server,
        ...(port !== undefined && !instanceName ? { port } : {}),
        requestTimeout: 20000,
        pool: {
            max: 10,
            min: 0,
            idleTimeoutMillis: 30000,
        },
        options: {
            encrypt: false,
            trustServerCertificate: true,
            connectTimeout: 8000,
            useUTC: false,
            ...(instanceName ? { instanceName } : {}),
        },
    };
}

export async function getMisPool() {
    if (misPool && misPool.connected) {
        return misPool;
    }
    if (connectingPromise) {
        return connectingPromise;
    }

    const cfg = buildMisConfig();
    connectingPromise = new sql.ConnectionPool(cfg)
        .connect()
        .then((pool) => {
            misPool = pool;
            pool.on("error", (err) => {
                logger.error(`[MIS SQL] Pool error (${cfg.server}): ${err?.message || err}`);
                misPool = null;
            });
            logger.info(`[MIS SQL] Connected to ${cfg.server}/${cfg.database}`);
            return pool;
        })
        .catch((err) => {
            misPool = null;
            throw err;
        })
        .finally(() => {
            connectingPromise = null;
        });

    return connectingPromise;
}

/**
 * Execute a parameterized query against the remote MIS SQL Server (192.168.90.12).
 * Uses `@p0`, `@p1`, ... placeholders corresponding to `params` array indices.
 */
export async function executeMisQuery(queryText, params = []) {
    const pool = await getMisPool();
    const request = pool.request();
    params.forEach((val, idx) => {
        request.input(`p${idx}`, val);
    });
    const result = await request.query(queryText);
    return result.recordset || [];
}

export function getMisConnectionMeta() {
    const misEnv = readMisEnv();
    return {
        host: misEnv.host,
        database: misEnv.database,
        port: Number.isFinite(misEnv.port) ? misEnv.port : 50580,
        instance: misEnv.instance || null,
    };
}
