import test from 'node:test';
import assert from 'node:assert/strict';
import {
    LOCK_TTL_MS,
    isLpaPdcaSheet,
    upsertActiveEditor,
    releaseActiveEditor,
    getActiveEditors,
    withSheetSaveMutex,
    _resetAllEditLocksForTest,
} from './lpaPdcaEditLock.service.js';

test('isLpaPdcaSheet identifies LPA PDCA sheets and excludes non-LPA sheets', () => {
    assert.equal(isLpaPdcaSheet('PDCA-LPA-REC-123-0-2026-12-17'), true);
    assert.equal(isLpaPdcaSheet('PDCA-100', { lpaCategory: 'assembly' }), true);
    assert.equal(isLpaPdcaSheet('PDCA-100', { topic: 'General PDCA' }), false);
});

test('tracks active editor and blocks other user until lock is released', () => {
    _resetAllEditLocksForTest();
    const sheetId = 'PDCA-LPA-TEST-1';
    const rahul = { id: 1, empId: 'EMP001', fullName: 'Rahul' };
    const rubina = { id: 2, empId: 'EMP002', fullName: 'Rubina' };

    upsertActiveEditor({ sheetId, user: rubina, sessionId: 'sess-rubina', rowNumber: 8 });

    // Rahul sees Rubina editing Row 8
    const forRahul = getActiveEditors(sheetId, { excludeUser: rahul, excludeSessionId: 'sess-rahul' });
    assert.equal(forRahul.length, 1);
    assert.equal(forRahul[0].employeeName, 'Rubina');
    assert.equal(forRahul[0].employeeId, 'EMP002');
    assert.equal(forRahul[0].rowNumber, 8);

    // Rubina does not block herself
    const forRubina = getActiveEditors(sheetId, { excludeUser: rubina, excludeSessionId: 'sess-rubina' });
    assert.equal(forRubina.length, 0);

    // Rubina stops editing -> Rahul is unblocked
    releaseActiveEditor({ sheetId, user: rubina, sessionId: 'sess-rubina' });
    const afterRelease = getActiveEditors(sheetId, { excludeUser: rahul, excludeSessionId: 'sess-rahul' });
    assert.equal(afterRelease.length, 0);
});

test('stale locks expire automatically after LOCK_TTL_MS', () => {
    _resetAllEditLocksForTest();
    const sheetId = 'PDCA-LPA-TEST-TTL';
    const rahul = { id: 1, empId: 'EMP001', fullName: 'Rahul' };
    const rubina = { id: 2, empId: 'EMP002', fullName: 'Rubina' };

    const realNow = Date.now;
    let fakeNow = 1_000_000;
    Date.now = () => fakeNow;
    try {
        upsertActiveEditor({ sheetId, user: rubina, sessionId: 'sess-rubina', rowNumber: 8 });
        assert.equal(getActiveEditors(sheetId, { excludeUser: rahul }).length, 1);

        // Advance past TTL
        fakeNow += LOCK_TTL_MS + 1000;
        assert.equal(getActiveEditors(sheetId, { excludeUser: rahul }).length, 0);
    } finally {
        Date.now = realNow;
    }
});

test('withSheetSaveMutex serializes concurrent save operations on the same sheet', async () => {
    _resetAllEditLocksForTest();
    const sheetId = 'PDCA-LPA-TEST-MUTEX';
    const order = [];

    const p1 = withSheetSaveMutex(sheetId, async () => {
        order.push('start-1');
        await new Promise((r) => setTimeout(r, 30));
        order.push('end-1');
        return 1;
    });

    const p2 = withSheetSaveMutex(sheetId, async () => {
        order.push('start-2');
        order.push('end-2');
        return 2;
    });

    const [r1, r2] = await Promise.all([p1, p2]);
    assert.equal(r1, 1);
    assert.equal(r2, 2);
    assert.deepEqual(order, ['start-1', 'end-1', 'start-2', 'end-2']);
});
