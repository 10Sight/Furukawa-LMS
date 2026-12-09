import React, { useState, useEffect, useRef } from 'react';
import {
  Mail,
  Send,
  X,
  Check,
  Loader2,
  Info,
  Plus,
  Trash2,
} from 'lucide-react';
import axiosInstance from '../../../services/requests/axiosInstance.js';
import { ptmMailApi } from '../../../pages/ptm/services/api';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * ProcessAuditSendMailModal
 * Email modal for Procedure Audit & Auditor List sheets, matching the PTM / PDCA / LPA SendMailModal UI:
 *  - To (Recipients) chip input
 *  - Multi-row CC support
 *  - Default To & CC management (Add / Attach / Remove Default Mails)
 *  - Remarks & email dispatch
 */
export default function ProcessAuditSendMailModal({
  isOpen,
  onClose,
  sheetMeta = null,
  title = 'Process Audit Sheet',
  onSendSuccess,
  onNotify,
}) {
  const [toInput, setToInput] = useState('');
  const [recipients, setRecipients] = useState([]);
  const [ccEmails, setCcEmails] = useState(['']);
  const [showCc, setShowCc] = useState(false);
  const [remarks, setRemarks] = useState('');
  const [sending, setSending] = useState(false);
  const [sentSuccess, setSentSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const [showDefaultMailPopup, setShowDefaultMailPopup] = useState(false);
  const [defaultToEmails, setDefaultToEmails] = useState([]);
  const [defaultCcEmails, setDefaultCcEmails] = useState([]);
  const [defaultToDraft, setDefaultToDraft] = useState([]);
  const [defaultCcDraft, setDefaultCcDraft] = useState([]);
  const [defaultMailsLoading, setDefaultMailsLoading] = useState(false);
  const [defaultMailsSaving, setDefaultMailsSaving] = useState(false);
  const [attachedDefaultToEmails, setAttachedDefaultToEmails] = useState([]);
  const [attachedDefaultCcEmails, setAttachedDefaultCcEmails] = useState([]);

  const ccInputsRef = useRef([]);
  const requestInFlightRef = useRef(false);
  const toInputRef = useRef(null);

  useEffect(() => {
    if (!isOpen) {
      setSending(false);
      setSentSuccess(false);
      requestInFlightRef.current = false;
      setShowDefaultMailPopup(false);
      return undefined;
    }

    setToInput('');
    setRecipients([]);
    setCcEmails(['']);
    setShowCc(false);
    setRemarks('');
    setErrorMessage('');
    setAttachedDefaultToEmails([]);
    setAttachedDefaultCcEmails([]);

    let active = true;
    setDefaultMailsLoading(true);
    ptmMailApi
      .getDefaultMailRecipients()
      .then((result) => {
        if (!active) return;
        const to = Array.isArray(result?.to) ? result.to : [];
        const cc = Array.isArray(result?.cc) ? result.cc : [];
        setDefaultToEmails(to);
        setDefaultCcEmails(cc);
        setDefaultToDraft(to);
        setDefaultCcDraft(cc);
      })
      .catch(() => {
        if (active) {
          setDefaultToEmails([]);
          setDefaultCcEmails([]);
        }
      })
      .finally(() => {
        if (active) setDefaultMailsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const notify = (type, message) => {
    if (type === 'error') {
      setErrorMessage(message);
      onNotify?.(`⚠️ ${message}`);
    } else {
      setErrorMessage('');
      onNotify?.(message);
    }
  };

  const addRecipient = (raw) => {
    const email = String(raw || '').trim().replace(/,$/, '');
    if (!email) return;
    if (!EMAIL_PATTERN.test(email)) {
      notify('error', `Invalid email address: ${email}`);
      return;
    }
    setErrorMessage('');
    if (!recipients.some((r) => r.toLowerCase() === email.toLowerCase())) {
      setRecipients((prev) => [...prev, email]);
    }
    setToInput('');
  };

  const handleToKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ',' || e.key === 'Tab') {
      if (toInput.trim()) {
        e.preventDefault();
        addRecipient(toInput);
      }
    } else if (e.key === 'Backspace' && !toInput && recipients.length > 0) {
      setRecipients((prev) => prev.slice(0, -1));
    }
  };

  const removeRecipient = (email) => {
    setRecipients((prev) => prev.filter((r) => r !== email));
    setAttachedDefaultToEmails((prev) =>
      prev.filter((e) => e.toLowerCase() !== email.toLowerCase())
    );
  };

  const handleAddCcRow = () => {
    setCcEmails((prev) => [...prev, '']);
    setTimeout(() => {
      const nextIdx = ccEmails.length;
      ccInputsRef.current[nextIdx]?.focus();
    }, 30);
  };

  const handleCcChange = (index, val) => {
    setCcEmails((prev) => {
      const next = [...prev];
      next[index] = val;
      return next;
    });
  };

  const handleRemoveCcRow = (index) => {
    if (ccEmails.length === 1) {
      setCcEmails(['']);
      setShowCc(false);
    } else {
      setCcEmails((prev) => prev.filter((_, i) => i !== index));
    }
  };

  const uniqueEmails = (list) => [
    ...new Map(
      list
        .map((email) => String(email || '').trim())
        .filter((email) => EMAIL_PATTERN.test(email))
        .map((email) => [email.toLowerCase(), email])
    ).values(),
  ];

  const openDefaultMailPopup = () => {
    setDefaultToDraft(defaultToEmails.length ? [...defaultToEmails, ''] : ['']);
    setDefaultCcDraft(defaultCcEmails.length ? [...defaultCcEmails, ''] : ['']);
    setShowDefaultMailPopup(true);
  };

  const saveDefaultEmails = async () => {
    const rawTo = defaultToDraft.map((e) => String(e || '').trim()).filter(Boolean);
    const rawCc = defaultCcDraft.map((e) => String(e || '').trim()).filter(Boolean);
    if ([...rawTo, ...rawCc].some((e) => !EMAIL_PATTERN.test(e))) {
      notify('error', 'Enter valid email addresses before saving default mails.');
      return;
    }
    const to = uniqueEmails(rawTo);
    const cc = uniqueEmails(rawCc);
    setDefaultMailsSaving(true);
    try {
      const result = await ptmMailApi.saveDefaultMailRecipients(to, cc);
      const savedTo = Array.isArray(result?.to) ? result.to : to;
      const savedCc = Array.isArray(result?.cc) ? result.cc : cc;
      setDefaultToEmails(savedTo);
      setDefaultCcEmails(savedCc);
      setShowDefaultMailPopup(false);
      notify('success', '✓ Default mail addresses saved.');
    } catch (err) {
      notify('error', err.message || 'Could not save default mail addresses.');
    } finally {
      setDefaultMailsSaving(false);
    }
  };

  const attachDefaultMails = () => {
    if (defaultMailsLoading) return;
    if (!defaultToEmails.length && !defaultCcEmails.length) {
      notify('error', 'No default mail addresses saved. Click Add Default Mails first.');
      return;
    }
    if (defaultToEmails.length) {
      setRecipients((prev) => uniqueEmails([...prev, ...defaultToEmails]));
      setAttachedDefaultToEmails(defaultToEmails);
    }
    if (defaultCcEmails.length) {
      const mergedCc = uniqueEmails([
        ...ccEmails.map((c) => c.trim()).filter(Boolean),
        ...defaultCcEmails,
      ]);
      setCcEmails(mergedCc.length ? mergedCc : ['']);
      setAttachedDefaultCcEmails(defaultCcEmails);
      setShowCc(true);
    }
    notify('success', '✓ Default mail addresses attached.');
  };

  const removeAttachedDefaults = () => {
    const toSet = new Set(attachedDefaultToEmails.map((e) => e.toLowerCase()));
    const ccSet = new Set(attachedDefaultCcEmails.map((e) => e.toLowerCase()));
    setRecipients((prev) => prev.filter((e) => !toSet.has(e.toLowerCase())));
    setCcEmails((prev) => {
      const remaining = prev.filter((e) => e.trim() && !ccSet.has(e.trim().toLowerCase()));
      return remaining.length ? remaining : [''];
    });
    setAttachedDefaultToEmails([]);
    setAttachedDefaultCcEmails([]);
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (requestInFlightRef.current || sending) return;

    const pendingTo = toInput.trim();
    const finalRecipients = pendingTo
      ? uniqueEmails([...recipients, pendingTo])
      : uniqueEmails(recipients);

    if (finalRecipients.length === 0) {
      notify('error', 'Enter at least one recipient email address.');
      toInputRef.current?.focus();
      return;
    }
    if (pendingTo && !EMAIL_PATTERN.test(pendingTo)) {
      notify('error', `Invalid email address: ${pendingTo}`);
      return;
    }

    const finalCc = uniqueEmails(ccEmails.map((c) => c.trim()).filter(Boolean));
    const invalidCc = ccEmails.find((c) => c.trim() && !EMAIL_PATTERN.test(c.trim()));
    if (invalidCc) {
      notify('error', `Invalid CC email address: ${invalidCc}`);
      return;
    }

    requestInFlightRef.current = true;
    setSending(true);
    setErrorMessage('');

    try {
      const docTitle = sheetMeta?.title || title || 'Process Audit Sheet';
      const docCode = sheetMeta?.code || '';
      const unit = sheetMeta?.unit || 'Bawal';
      const submittedBy = sheetMeta?.submittedBy || 'Authorized User';
      const revStatus = sheetMeta?.status || 'Pending';

      await axiosInstance.post('/api/requisition/send-email', {
        requisitionId: sheetMeta?.id || '',
        requisitionType: 'Process Audit',
        to: finalRecipients,
        cc: finalCc.join(', '),
        subject: `[Process Audit - ${revStatus}] ${docTitle}${docCode ? ` (${docCode})` : ''} - ${unit}`,
        topic: `${docTitle}${docCode ? ` (${docCode})` : ''}`,
        unit,
        department: 'Process Audit',
        section: sheetMeta?.formKey || 'Procedure Audit',
        submittedBy,
        note: remarks.trim(),
      });

      setSentSuccess(true);
      notify('success', `✓ Email sent to ${finalRecipients.join(', ')}`);
      onSendSuccess?.();
      setTimeout(() => {
        onClose?.();
      }, 900);
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Email could not be sent. Please try again.';
      notify('error', msg);
    } finally {
      requestInFlightRef.current = false;
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 border border-blue-200">
              <Mail className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800">Send Mail — {title}</h2>
              <p className="text-xs text-slate-500">
                Notify approvers &amp; stakeholders about the submitted revision (Pending).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/60 hover:text-slate-600 cursor-pointer"
            aria-label="Close mail modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSend} className="p-6 space-y-4">
          {errorMessage && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {errorMessage}
            </div>
          )}

          {/* Default Mails Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5">
            <div className="flex items-center gap-1.5 text-xs text-slate-600">
              <Info className="h-4 w-4 text-blue-500 shrink-0" />
              <span>
                Default Mails: <strong>{defaultToEmails.length} To</strong>,{' '}
                <strong>{defaultCcEmails.length} CC</strong>
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={openDefaultMailPopup}
                disabled={sending || defaultMailsLoading}
                className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg whitespace-nowrap disabled:opacity-50 cursor-pointer"
              >
                Add Default Mails
              </button>
              <button
                type="button"
                onClick={attachDefaultMails}
                disabled={
                  sending ||
                  defaultMailsLoading ||
                  (!defaultToEmails.length && !defaultCcEmails.length)
                }
                className="px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg whitespace-nowrap disabled:opacity-50 cursor-pointer"
              >
                Attach Default Mails
              </button>
              {(attachedDefaultToEmails.length > 0 || attachedDefaultCcEmails.length > 0) && (
                <button
                  type="button"
                  onClick={removeAttachedDefaults}
                  className="px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg whitespace-nowrap cursor-pointer"
                >
                  Remove Defaults
                </button>
              )}
            </div>
          </div>

          {/* To Field */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-slate-700">
                To <span className="text-rose-500">*</span>
              </label>
              {!showCc && (
                <button
                  type="button"
                  onClick={() => setShowCc(true)}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                >
                  + Add CC
                </button>
              )}
            </div>
            <div
              onClick={() => toInputRef.current?.focus()}
              className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/20"
            >
              {recipients.map((email) => (
                <span
                  key={email}
                  className="inline-flex items-center gap-1 rounded-lg bg-blue-50 border border-blue-200 px-2 py-0.5 text-xs font-medium text-blue-700"
                >
                  <span>{email}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeRecipient(email);
                    }}
                    className="text-blue-400 hover:text-blue-700 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
              <input
                ref={toInputRef}
                type="email"
                value={toInput}
                onChange={(e) => setToInput(e.target.value)}
                onKeyDown={handleToKeyDown}
                onBlur={() => toInput.trim() && addRecipient(toInput)}
                placeholder={recipients.length === 0 ? 'Enter recipient email and press Enter...' : 'Add another email...'}
                className="min-w-[180px] flex-1 bg-transparent text-xs sm:text-sm text-slate-800 outline-none"
              />
            </div>
          </div>

          {/* CC Field */}
          {showCc && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700">CC</label>
                <button
                  type="button"
                  onClick={handleAddCcRow}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add CC Row</span>
                </button>
              </div>
              <div className="space-y-2 max-h-32 overflow-y-auto pr-1">
                {ccEmails.map((val, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      ref={(el) => {
                        ccInputsRef.current[idx] = el;
                      }}
                      type="email"
                      value={val}
                      onChange={(e) => handleCcChange(idx, e.target.value)}
                      placeholder="cc@example.com"
                      className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs sm:text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveCcRow(idx)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      aria-label="Remove CC row"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Remarks */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Remarks (Optional)</label>
            <textarea
              rows={3}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Add any remarks or notes for the approvers..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={sending}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              Skip / Close
            </button>
            <button
              type="submit"
              disabled={sending || sentSuccess}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer shadow-xs"
            >
              {sending ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Sending...</span>
                </>
              ) : sentSuccess ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Sent</span>
                </>
              ) : (
                <>
                  <Send className="h-3.5 w-3.5" />
                  <span>Send Mail</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Default Mail Configuration Popup */}
      {showDefaultMailPopup && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50">
              <h3 className="text-sm font-bold text-slate-800">Default Email Addresses</h3>
              <button
                type="button"
                onClick={() => setShowDefaultMailPopup(false)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 max-h-[65vh] overflow-y-auto">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-slate-700">Default To Addresses</span>
                  <button
                    type="button"
                    onClick={() => setDefaultToDraft((p) => [...p, ''])}
                    className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                  >
                    + Add
                  </button>
                </div>
                <div className="space-y-1.5">
                  {defaultToDraft.map((val, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="email"
                        value={val}
                        onChange={(e) =>
                          setDefaultToDraft((p) => p.map((v, i) => (i === idx ? e.target.value : v)))
                        }
                        placeholder="user@example.com"
                        className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs outline-none focus:border-blue-500"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setDefaultToDraft((p) => (p.length === 1 ? [''] : p.filter((_, i) => i !== idx)))
                        }
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-slate-700">Default CC Addresses</span>
                  <button
                    type="button"
                    onClick={() => setDefaultCcDraft((p) => [...p, ''])}
                    className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                  >
                    + Add
                  </button>
                </div>
                <div className="space-y-1.5">
                  {defaultCcDraft.map((val, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="email"
                        value={val}
                        onChange={(e) =>
                          setDefaultCcDraft((p) => p.map((v, i) => (i === idx ? e.target.value : v)))
                        }
                        placeholder="cc@example.com"
                        className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs outline-none focus:border-blue-500"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setDefaultCcDraft((p) => (p.length === 1 ? [''] : p.filter((_, i) => i !== idx)))
                        }
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-200 bg-slate-50">
              <button
                type="button"
                onClick={() => setShowDefaultMailPopup(false)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveDefaultEmails}
                disabled={defaultMailsSaving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
              >
                {defaultMailsSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Save</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
