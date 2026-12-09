import { executeQuery } from "../db/mssqlHelper.js";
import migrationHelper from "../db/migrationHelper.js";
import logger from "../logger/winston.logger.js";
import {
  COST_SAVING_2024_SECTIONS,
  COST_SAVING_2025_SECTIONS,
  COST_SAVING_2026_SECTIONS,
} from "../data/costSavingSeedData.js";

const EMPTY_MONTHS = () => Array(12).fill("");

function normalizeMonths(arr) {
  const out = EMPTY_MONTHS();
  if (!Array.isArray(arr)) return out;
  for (let i = 0; i < 12; i++) {
    const v = arr[i];
    out[i] = v === null || v === undefined ? "" : String(v);
  }
  return out;
}

function safeParseJsonArray(val) {
  if (Array.isArray(val)) return normalizeMonths(val);
  if (typeof val !== "string" || !val.trim()) return EMPTY_MONTHS();
  try {
    return normalizeMonths(JSON.parse(val));
  } catch {
    return EMPTY_MONTHS();
  }
}

class CostSaving {
  static async init() {
    try {
      if (!(await migrationHelper.tableExists("cost_saving_plans"))) {
        await executeQuery(`
          CREATE TABLE cost_saving_plans (
            id INT IDENTITY(1,1) PRIMARY KEY,
            unit NVARCHAR(50) NOT NULL,
            projectName NVARCHAR(255) NOT NULL,
            year NVARCHAR(10) NOT NULL,
            ownerId INT NULL,
            ownerName NVARCHAR(150) NOT NULL,
            planType NVARCHAR(30) DEFAULT 'YEARLY',
            createdAt DATETIME DEFAULT GETDATE(),
            updatedAt DATETIME DEFAULT GETDATE()
          )
        `);
        logger.info("cost_saving_plans table created in MSSQL");
      }

      if (!(await migrationHelper.tableExists("cost_saving_projects"))) {
        await executeQuery(`
          CREATE TABLE cost_saving_projects (
            id INT IDENTITY(1,1) PRIMARY KEY,
            planId INT NOT NULL,
            projectIndex INT NOT NULL,
            departmentId INT NULL,
            departmentName NVARCHAR(150) NOT NULL,
            createdBy INT NULL,
            createdAt DATETIME DEFAULT GETDATE(),
            updatedAt DATETIME DEFAULT GETDATE(),
            CONSTRAINT FK_cs_projects_plan FOREIGN KEY (planId) REFERENCES cost_saving_plans(id) ON DELETE CASCADE
          )
        `);
        logger.info("cost_saving_projects table created in MSSQL");
      }

      if (!(await migrationHelper.tableExists("cost_saving_rows"))) {
        await executeQuery(`
          CREATE TABLE cost_saving_rows (
            id INT IDENTITY(1,1) PRIMARY KEY,
            projectId INT NOT NULL,
            rowIndex INT NOT NULL,
            srNo NVARCHAR(30) NULL,
            itemName NVARCHAR(500) DEFAULT '',
            deptLabel NVARCHAR(150) NULL,
            investmentMinr NVARCHAR(50) DEFAULT '',
            investmentActualMinr NVARCHAR(50) DEFAULT '',
            totalPlanSaving NVARCHAR(50) DEFAULT '',
            planValues NVARCHAR(MAX) NULL,
            actualValues NVARCHAR(MAX) NULL,
            rowHighlight NVARCHAR(30) NULL,
            isRed BIT DEFAULT 0,
            createdAt DATETIME DEFAULT GETDATE(),
            updatedAt DATETIME DEFAULT GETDATE(),
            CONSTRAINT FK_cs_rows_project FOREIGN KEY (projectId) REFERENCES cost_saving_projects(id) ON DELETE CASCADE
          )
        `);
        logger.info("cost_saving_rows table created in MSSQL");
      }

      await migrationHelper.ensureColumnExists(
        "cost_saving_plans",
        "planType",
        "NVARCHAR(30) DEFAULT 'YEARLY'"
      );
      await migrationHelper.ensureColumnExists(
        "cost_saving_rows",
        "investmentActualMinr",
        "NVARCHAR(50) DEFAULT ''"
      );

      await this.seedInitialPlans();
    } catch (error) {
      logger.error("Failed to initialize cost_saving tables:", error.message);
    }
  }

  static async seedInitialPlans() {
    const [countRows] = await executeQuery("SELECT COUNT(*) as cnt FROM cost_saving_plans");
    if (countRows?.[0]?.cnt > 0) return;

    let deptMap = new Map();
    try {
      const [depts] = await executeQuery("SELECT id, name FROM departments WHERE isDeleted = 0 OR isDeleted IS NULL");
      for (const d of depts || []) {
        if (d?.name) deptMap.set(String(d.name).trim().toLowerCase(), d.id);
      }
    } catch {
      // ignore if departments table shape differs
    }

    const seeds = [
      {
        unit: "Bawal",
        projectName: "Cost Saving - 2026",
        year: "2026",
        ownerName: "Cost Saving Team",
        sections: COST_SAVING_2026_SECTIONS,
      },
      {
        unit: "Bawal",
        projectName: "Carry Forward - 2025",
        year: "2025",
        ownerName: "Cost Saving Team",
        sections: COST_SAVING_2025_SECTIONS,
      },
      {
        unit: "Bawal",
        projectName: "Implemented - Cost Reduction Projects",
        year: "2024",
        ownerName: "Cost Saving Team",
        sections: COST_SAVING_2024_SECTIONS,
      },
    ];

    for (const seed of seeds) {
      const [planRes] = await executeQuery(
        `INSERT INTO cost_saving_plans (unit, projectName, year, ownerId, ownerName)
         OUTPUT INSERTED.id
         VALUES (?, ?, ?, ?, ?)`,
        [seed.unit, seed.projectName, seed.year, null, seed.ownerName]
      );
      const planId = planRes?.[0]?.id;
      if (!planId) continue;

      let pIdx = 1;
      for (const sec of seed.sections) {
        const deptName = sec.department;
        const deptId = deptMap.get(String(deptName).trim().toLowerCase()) || null;
        const [projRes] = await executeQuery(
          `INSERT INTO cost_saving_projects (planId, projectIndex, departmentId, departmentName, createdBy)
           OUTPUT INSERTED.id
           VALUES (?, ?, ?, ?, ?)`,
          [planId, pIdx, deptId, deptName, null]
        );
        const projectId = projRes?.[0]?.id;
        if (!projectId) continue;

        let rIdx = 1;
        for (const item of sec.items || []) {
          const highlight = item.isRedBg
            ? "red"
            : item.isPeachBg
              ? "peach"
              : item.isYellowBg
                ? "yellow"
                : item.isGreenBg
                  ? "green"
                  : null;
          await executeQuery(
            `INSERT INTO cost_saving_rows
             (projectId, rowIndex, srNo, itemName, deptLabel, investmentMinr, totalPlanSaving, planValues, actualValues, rowHighlight, isRed)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              projectId,
              rIdx,
              item.srNo || `${pIdx}.${rIdx}`,
              item.item || "",
              item.deptLabel || null,
              item.inv !== undefined && item.inv !== null ? String(item.inv) : "",
              item.totalPlan !== undefined && item.totalPlan !== null ? String(item.totalPlan) : "",
              JSON.stringify(normalizeMonths(item.plan)),
              JSON.stringify(normalizeMonths(item.actual)),
              highlight,
              item.isRed ? 1 : 0,
            ]
          );
          rIdx++;
        }
        pIdx++;
      }
    }
    logger.info("Seeded default 2024, 2025, 2026 Cost Saving plans for Bawal Unit");
  }

  static async listPlans({ unit, year }) {
    const conditions = ["(planType = 'YEARLY' OR planType IS NULL)"];
    const params = [];
    if (unit && unit !== "ALL") {
      conditions.push("unit = ?");
      params.push(unit);
    }
    if (year && year !== "ALL") {
      conditions.push("year = ?");
      params.push(String(year));
    }
    const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    const [rows] = await executeQuery(
      `SELECT id, unit, projectName, year, ownerId, ownerName, planType, createdAt, updatedAt
       FROM cost_saving_plans
       ${whereClause}
       ORDER BY TRY_CAST(year AS INT) DESC, id DESC`,
      params
    );
    return rows || [];
  }

  static async getOrCreateCarryForwardPlan({ unit, year, ownerId, ownerName }) {
    const targetYear = String(year || new Date().getFullYear());
    const [existing] = await executeQuery(
      `SELECT id, unit, projectName, year, ownerId, ownerName, planType, createdAt, updatedAt
       FROM cost_saving_plans
       WHERE unit = ? AND year = ? AND planType = 'CARRY_FORWARD'
       ORDER BY id ASC`,
      [unit, targetYear]
    );
    if (existing?.[0]) return existing[0];

    const [created] = await executeQuery(
      `INSERT INTO cost_saving_plans (unit, projectName, year, ownerId, ownerName, planType)
       OUTPUT INSERTED.id, INSERTED.unit, INSERTED.projectName, INSERTED.year, INSERTED.ownerId, INSERTED.ownerName, INSERTED.planType, INSERTED.createdAt, INSERTED.updatedAt
       VALUES (?, 'Carry Forward', ?, ?, ?, 'CARRY_FORWARD')`,
      [unit, targetYear, ownerId || null, ownerName || "Cost Saving Team"]
    );
    return created?.[0] || null;
  }

  static async findPlanById(planId) {
    const [rows] = await executeQuery(
      `SELECT id, unit, projectName, year, ownerId, ownerName, createdAt, updatedAt
       FROM cost_saving_plans WHERE id = ?`,
      [planId]
    );
    return rows?.[0] || null;
  }

  static async createPlan({ unit, projectName, year, ownerId, ownerName }) {
    const [rows] = await executeQuery(
      `INSERT INTO cost_saving_plans (unit, projectName, year, ownerId, ownerName)
       OUTPUT INSERTED.id, INSERTED.unit, INSERTED.projectName, INSERTED.year, INSERTED.ownerId, INSERTED.ownerName, INSERTED.createdAt, INSERTED.updatedAt
       VALUES (?, ?, ?, ?, ?)`,
      [unit, projectName.trim(), String(year).trim(), ownerId || null, ownerName || "Unknown"]
    );
    return rows?.[0] || null;
  }

  static async deletePlan(planId) {
    await executeQuery(`DELETE FROM cost_saving_plans WHERE id = ?`, [planId]);
  }

  static async getPlanSheet(planId) {
    const plan = await this.findPlanById(planId);
    if (!plan) return null;

    const [projects] = await executeQuery(
      `SELECT id, planId, projectIndex, departmentId, departmentName, createdBy, createdAt, updatedAt
       FROM cost_saving_projects
       WHERE planId = ?
       ORDER BY projectIndex ASC, id ASC`,
      [planId]
    );

    const [allRows] = await executeQuery(
      `SELECT r.id, r.projectId, r.rowIndex, r.srNo, r.itemName, r.deptLabel,
              r.investmentMinr, r.investmentActualMinr, r.totalPlanSaving, r.planValues, r.actualValues,
              r.rowHighlight, r.isRed, r.createdAt, r.updatedAt
       FROM cost_saving_rows r
       INNER JOIN cost_saving_projects p ON r.projectId = p.id
       WHERE p.planId = ?
       ORDER BY p.projectIndex ASC, r.rowIndex ASC, r.id ASC`,
      [planId]
    );

    const rowsByProject = new Map();
    for (const r of allRows || []) {
      const parsed = {
        id: r.id,
        projectId: r.projectId,
        rowIndex: r.rowIndex,
        srNo: r.srNo,
        itemName: r.itemName || "",
        deptLabel: r.deptLabel || "",
        investmentMinr: r.investmentMinr || "",
        investmentActualMinr: r.investmentActualMinr || "",
        totalPlanSaving: r.totalPlanSaving || "",
        planValues: safeParseJsonArray(r.planValues),
        actualValues: safeParseJsonArray(r.actualValues),
        rowHighlight: r.rowHighlight || null,
        isRed: !!r.isRed,
      };
      if (!rowsByProject.has(r.projectId)) rowsByProject.set(r.projectId, []);
      rowsByProject.get(r.projectId).push(parsed);
    }

    const enrichedProjects = (projects || []).map((p) => ({
      ...p,
      rows: rowsByProject.get(p.id) || [],
    }));

    return { plan, projects: enrichedProjects };
  }

  static async addProject({ planId, departmentId, departmentName, rowCount, createdBy }) {
    const [maxRows] = await executeQuery(
      `SELECT ISNULL(MAX(projectIndex), 0) as maxIdx FROM cost_saving_projects WHERE planId = ?`,
      [planId]
    );
    const nextProjectIndex = (maxRows?.[0]?.maxIdx || 0) + 1;

    const [projRes] = await executeQuery(
      `INSERT INTO cost_saving_projects (planId, projectIndex, departmentId, departmentName, createdBy)
       OUTPUT INSERTED.id, INSERTED.planId, INSERTED.projectIndex, INSERTED.departmentId, INSERTED.departmentName
       VALUES (?, ?, ?, ?, ?)`,
      [planId, nextProjectIndex, departmentId || null, departmentName.trim(), createdBy || null]
    );
    const project = projRes?.[0];
    if (!project) return null;

    const count = Math.max(1, Math.min(50, Number(rowCount) || 1));
    const emptyMonths = JSON.stringify(EMPTY_MONTHS());
    for (let i = 1; i <= count; i++) {
      await executeQuery(
        `INSERT INTO cost_saving_rows
         (projectId, rowIndex, srNo, itemName, investmentMinr, totalPlanSaving, planValues, actualValues)
         VALUES (?, ?, ?, '', '', '', ?, ?)`,
        [project.id, i, `${nextProjectIndex}.${i}`, emptyMonths, emptyMonths]
      );
    }

    return project;
  }

  static async findProjectById(projectId) {
    const [rows] = await executeQuery(
      `SELECT id, planId, projectIndex, departmentId, departmentName, createdBy
       FROM cost_saving_projects WHERE id = ?`,
      [projectId]
    );
    return rows?.[0] || null;
  }

  static async addRowToProject(projectId) {
    const project = await this.findProjectById(projectId);
    if (!project) return null;

    const [maxRows] = await executeQuery(
      `SELECT ISNULL(MAX(rowIndex), 0) as maxIdx FROM cost_saving_rows WHERE projectId = ?`,
      [projectId]
    );
    const nextRowIndex = (maxRows?.[0]?.maxIdx || 0) + 1;
    const srNo = `${project.projectIndex}.${nextRowIndex}`;
    const emptyMonths = JSON.stringify(EMPTY_MONTHS());

    const [inserted] = await executeQuery(
      `INSERT INTO cost_saving_rows
       (projectId, rowIndex, srNo, itemName, investmentMinr, investmentActualMinr, totalPlanSaving, planValues, actualValues)
       OUTPUT INSERTED.id, INSERTED.projectId, INSERTED.rowIndex, INSERTED.srNo, INSERTED.itemName, INSERTED.investmentMinr, INSERTED.investmentActualMinr, INSERTED.totalPlanSaving, INSERTED.planValues, INSERTED.actualValues
       VALUES (?, ?, ?, '', '', '', '', ?, ?)`,
      [projectId, nextRowIndex, srNo, emptyMonths, emptyMonths]
    );
    const r = inserted?.[0];
    if (!r) return null;
    return {
      ...r,
      planValues: safeParseJsonArray(r.planValues),
      actualValues: safeParseJsonArray(r.actualValues),
    };
  }

  static async findRowWithProject(rowId) {
    const [rows] = await executeQuery(
      `SELECT r.*, p.planId, p.projectIndex, p.departmentId, p.departmentName
       FROM cost_saving_rows r
       INNER JOIN cost_saving_projects p ON r.projectId = p.id
       WHERE r.id = ?`,
      [rowId]
    );
    return rows?.[0] || null;
  }

  static async updateRow(rowId, updates) {
    const fields = [];
    const params = [];

    if (updates.itemName !== undefined) {
      fields.push("itemName = ?");
      params.push(String(updates.itemName));
    }
    if (updates.investmentMinr !== undefined) {
      fields.push("investmentMinr = ?");
      params.push(String(updates.investmentMinr));
    }
    if (updates.investmentActualMinr !== undefined) {
      fields.push("investmentActualMinr = ?");
      params.push(String(updates.investmentActualMinr));
    }
    if (updates.totalPlanSaving !== undefined) {
      fields.push("totalPlanSaving = ?");
      params.push(String(updates.totalPlanSaving));
    }
    if (updates.planValues !== undefined) {
      fields.push("planValues = ?");
      params.push(JSON.stringify(normalizeMonths(updates.planValues)));
    }
    if (updates.actualValues !== undefined) {
      fields.push("actualValues = ?");
      params.push(JSON.stringify(normalizeMonths(updates.actualValues)));
    }

    if (fields.length === 0) return null;

    fields.push("updatedAt = GETDATE()");
    params.push(rowId);

    await executeQuery(
      `UPDATE cost_saving_rows SET ${fields.join(", ")} WHERE id = ?`,
      params
    );
    return await this.findRowWithProject(rowId);
  }

  static async deleteRow(rowId) {
    const row = await this.findRowWithProject(rowId);
    if (!row) return null;

    const [countRows] = await executeQuery(
      `SELECT COUNT(*) as cnt FROM cost_saving_rows WHERE projectId = ?`,
      [row.projectId]
    );
    const totalRows = countRows?.[0]?.cnt || 0;

    if (totalRows <= 1) {
      // Last remaining row -> delete the whole project and re-index remaining projects in this plan
      await executeQuery(`DELETE FROM cost_saving_projects WHERE id = ?`, [row.projectId]);
      const [remProjects] = await executeQuery(
        `SELECT id FROM cost_saving_projects WHERE planId = ? ORDER BY projectIndex ASC, id ASC`,
        [row.planId]
      );
      let pIdx = 1;
      for (const proj of remProjects || []) {
        await executeQuery(
          `UPDATE cost_saving_projects SET projectIndex = ? WHERE id = ?`,
          [pIdx, proj.id]
        );
        const [projRows] = await executeQuery(
          `SELECT id, rowIndex FROM cost_saving_rows WHERE projectId = ? ORDER BY rowIndex ASC, id ASC`,
          [proj.id]
        );
        let rIdx = 1;
        for (const pr of projRows || []) {
          await executeQuery(
            `UPDATE cost_saving_rows SET rowIndex = ?, srNo = ? WHERE id = ?`,
            [rIdx, `${pIdx}.${rIdx}`, pr.id]
          );
          rIdx++;
        }
        pIdx++;
      }
      return { deletedProject: true };
    }

    await executeQuery(`DELETE FROM cost_saving_rows WHERE id = ?`, [rowId]);

    // Re-index remaining rows in this project so srNo stays sequential (x.1, x.2, ...)
    const [remaining] = await executeQuery(
      `SELECT id FROM cost_saving_rows WHERE projectId = ? ORDER BY rowIndex ASC, id ASC`,
      [row.projectId]
    );
    let idx = 1;
    for (const r of remaining || []) {
      await executeQuery(
        `UPDATE cost_saving_rows SET rowIndex = ?, srNo = ? WHERE id = ?`,
        [idx, `${row.projectIndex}.${idx}`, r.id]
      );
      idx++;
    }
    return { deletedProject: false };
  }
}

export default CostSaving;
