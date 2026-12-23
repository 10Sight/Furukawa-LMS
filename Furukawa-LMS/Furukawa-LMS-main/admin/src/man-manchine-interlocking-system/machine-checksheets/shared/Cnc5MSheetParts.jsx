import React from 'react';

export const DEFAULT_CRIMPING_CONFIG = {
  headers: [
    // Row 1
    [{ text: 'Daily 5M Recording Man -Crimping section', colSpan: 42, className: 'bg-blue-50 text-lg font-bold' }],
    // Row 2
    [{ text: '*If any part NG during retroactive and containment inspection then 100% parts to be check since last OK (Set up / In-process)', colSpan: 42, className: 'bg-yellow-50 text-red-600 font-semibold text-[16px]' }],
    // Row 3
    [
      { text: '(To be filled by Leader / Supervisor)', colSpan: 7, className: 'bg-gray-100' },
      { text: 'Auth. Person', colSpan: 3, className: 'bg-emerald-50 text-emerald-800 font-bold border-black' },
      { text: '(To be filled by Leader / Supervisor)', colSpan: 7, className: 'bg-gray-100' },
      { text: 'Retroactive Inspection (To be filled by Leader / Supervisor Before Change)', colSpan: 6, className: 'bg-gray-100' },
      { text: 'Set up Approval After Change (To be filled by Quality dept., Pick 5 samples for judgement)', colSpan: 9, className: 'bg-gray-100' },
      { text: 'Containment Action if required', colSpan: 7, className: 'bg-gray-100' },
      { text: 'Process Owner', rowSpan: 3 },
      { text: 'Approved By (QA Incharge)', rowSpan: 3 },
      { text: 'Approve or Reject', rowSpan: 3, className: 'bg-slate-100 font-bold' },
    ],
    // Row 4
    [
      { text: 'Sr. No.', rowSpan: 2 },
      { text: 'Date', rowSpan: 2 },
      { text: 'Station M/C No', rowSpan: 2 },
      { text: 'Shift', rowSpan: 2 },
      { text: 'Planned / <br /> Un-Planned', rowSpan: 2 },
      { text: 'Problem', rowSpan: 2 },
      { text: 'Process Name', rowSpan: 2 },
      { text: 'Auth. Operator / <br /> Inspector Name', rowSpan: 2 },
      { text: 'Operator Code / <br /> ID', rowSpan: 2 },
      { text: 'Current <br /> Skill <br /> Level', rowSpan: 2 },
      { text: 'Req. Min <br /> Skill Level', rowSpan: 2 },
      { text: 'Deputy Person Name (If req.)', rowSpan: 2 },
      { text: 'Operator <br /> Code', rowSpan: 2 },
      { text: 'Actual Skill <br /> Level', rowSpan: 2 },
      { text: 'Deputed From <br /> (Line/Process/Station)', rowSpan: 2 },
      { text: 'Deputation Plan <br /> (Date)', rowSpan: 2 },
      { text: 'OJT Status <br /> (Attached OJT sheet)', rowSpan: 2 },

      { text: 'Last Produced Part Status <br /> Parameters', rowSpan: 2 },
      { text: 'Standard', colSpan: 2 },
      { text: 'Result', colSpan: 2 },
      { text: 'Status', rowSpan: 2, isSplit: true, splitLabels: ['Status', 'Prod Supr Sign'] },

      { text: 'Inspector Name', rowSpan: 2 },
      { text: 'Part No.', rowSpan: 2 },
      { text: 'Lot No.', rowSpan: 2 },
      { text: 'Circuit No.', rowSpan: 2 },
      { text: 'Set up Verification (Parameters)', rowSpan: 2 },
      { text: 'Result (After Change)', colSpan: 2 },
      { text: 'QA Shift In-charge name', rowSpan: 2 },
      { text: 'Status', rowSpan: 2 },

      { text: 'Support Person Name', rowSpan: 2 },
      { text: 'Visual Check (100%)', colSpan: 2 },
      { text: 'Dimension Check (Every 2 hours)', colSpan: 3 },
      { text: 'Remarks', rowSpan: 2 },
    ],
    // Row 5
    [
      { text: 'F' }, { text: 'R' }, { text: 'F' }, { text: 'R' },
      { text: 'F' }, { text: 'R' },
      { text: 'Produced Qty.' }, { text: 'NG Qty.' },
      { text: '1st Check' }, { text: '2nd Check' }, { text: '3rd Check' },
    ],
  ],
};

export const DEFAULT_CHANGE_TYPE_CONFIG = {
  title: '5M Change type: Man',
  rows: [
    [
      { text: 'Expected Change (Planned)', rowSpan: 7, className: 'border border-black p-1.5 text-center font-bold align-middle bg-slate-50' },
      { text: 'Associate on planned leave / Absent without information (During start of shift)', rowSpan: 2, className: 'border border-black py-0.5 px-1' },
      { text: 'Depute operator on station of same skill', className: 'border border-black py-0.5 px-1' },
      { text: 'OJT', className: 'border border-black p-1 text-center font-semibold' },
      { text: 'First Part Approval', className: 'border border-black p-1 text-center font-semibold' },
      { text: 'Containment Action', className: 'border border-black p-1 text-center font-semibold' },
      { text: 'Un-expected Change (Un-planned)', rowSpan: 7, className: 'border border-black p-1.5 text-center font-bold align-middle bg-slate-50' },
      { text: 'Support operator / Work load (VD) adjustment', rowSpan: 2, className: 'border border-black py-0.5 px-1' },
      { text: '(a) Depute associates from similar skill and process from same or other line/machine', className: 'border border-black py-0.5 px-1' },
      { text: 'OJT', className: 'border border-black p-1 text-center font-semibold' },
      { text: 'First Part Approval', className: 'border border-black p-1 text-center font-semibold' },
      { text: 'Containment Action', className: 'border border-black p-1 text-center font-semibold' },
      { text: 'Abnormal Condition', rowSpan: 7, className: 'border border-black p-1.5 text-center font-bold align-middle bg-slate-50' },
      { text: 'Extent working hours from 8 hrs (Over time)', rowSpan: 4, className: 'border border-black py-0.5 px-1' },
      { text: 'Expert person shall check produced part (line/station/process change during over time)', className: 'border border-black py-0.5 px-1' },
      { text: 'OJT', className: 'border border-black p-1 text-center font-semibold' },
      { text: 'First Part Approval', className: 'border border-black p-1 text-center font-semibold' },
    ],
    [
      { text: 'In case of less skill- a) less skill associates can produce parts under supervision of expert', className: 'border border-black py-0.5 px-1' },
      { text: 'OJT', className: 'border border-black p-0.5 text-center font-semibold' },
      { text: 'First Part Approval', className: 'border border-black p-0.5 text-center font-semibold' },
      { text: 'Containment Action', className: 'border border-black p-0.5 text-center font-semibold' },
      { text: 'In case of less skill- (b) less skill associates under supervision of expert after training of defects', className: 'border border-black py-0.5 px-1' },
      { text: 'OJT', className: 'border border-black p-0.5 text-center font-semibold' },
      { text: 'First Part Approval', className: 'border border-black p-0.5 text-center font-semibold' },
      { text: 'Containment Action', className: 'border border-black p-0.5 text-center font-semibold' },
      { text: '', className: 'border border-black py-0.5 px-1' },
      { text: '', className: 'border border-black py-0.5 px-1 text-center' },
      { text: '', className: 'border border-black py-0.5 px-1 text-center' },
    ],
    [
      { text: 'New associates', className: 'border border-black py-0.5 px-1' },
      { text: 'Depute new associate to work station under supervision of expert', className: 'border border-black py-0.5 px-1' },
      { text: 'OJT', className: 'border border-black p-0.5 text-center font-semibold' },
      { text: 'First Part Approval', className: 'border border-black p-0.5 text-center font-semibold' },
      { text: 'Containment Action', className: 'border border-black p-0.5 text-center font-semibold' },
      { text: 'Gate pass due to emergency (Operator not able to work due to sickness or accident)', rowSpan: 2, className: 'border border-black py-0.5 px-1' },
      { text: 'Operator of same skill deputed', className: 'border border-black py-0.5 px-1' },
      { text: '', className: 'border border-black py-0.5 px-1 text-center' },
      { text: 'First Part Approval', className: 'border border-black p-0.5 text-center font-semibold' },
      { text: 'Retroactive', className: 'border border-black p-0.5 text-center font-semibold' },
      { text: '', className: 'border border-black py-0.5 px-1' },
      { text: '', className: 'border border-black py-0.5 px-1 text-center' },
      { text: '', className: 'border border-black py-0.5 px-1 text-center' },
    ],
    [
      { text: 'Job Rotation / Multi-skill', className: 'border border-black py-0.5 px-1' },
      { text: 'Part/Product training before placing on the station', className: 'border border-black py-0.5 px-1' },
      { text: 'OJT', className: 'border border-black p-0.5 text-center font-semibold' },
      { text: 'First Part Approval', className: 'border border-black p-0.5 text-center font-semibold' },
      { text: 'Containment Action', className: 'border border-black p-0.5 text-center font-semibold' },
      { text: 'Operator unskilled deputed', className: 'border border-black p-0.5 text-center font-semibold' },
      { text: 'OJT', className: 'border border-black p-0.5 text-center font-semibold' },
      { text: 'First Part Approval', className: 'border border-black p-0.5 text-center font-semibold' },
      { text: 'Containment Action', className: 'border border-black p-0.5 text-center font-semibold' },
      { text: '', className: 'border border-black py-0.5 px-1' },
      { text: '', className: 'border border-black py-0.5 px-1 text-center' },
      { text: '', className: 'border border-black py-0.5 px-1 text-center' },
    ],
    [
      { text: 'Associate work after Long vacation (1 month)', className: 'border border-black py-0.5 px-1' },
      { text: 'Depute associate under supervision of expert', className: 'border border-black py-0.5 px-1' },
      { text: 'OJT', className: 'border border-black p-1 text-center font-semibold' },
      { text: 'First Part Approval', className: 'border border-black p-1 text-center font-semibold' },
      { text: 'Containment Action', className: 'border border-black p-1 text-center font-semibold' },
      { text: '', className: 'border border-black py-0.5 px-1' },
      { text: '', className: 'border border-black py-0.5 px-1' },
      { text: '', className: 'border border-black p-1 text-center' },
      { text: '', className: 'border border-black p-1 text-center' },
      { text: '', className: 'border border-black p-1 text-center' },
      { text: '', className: 'border border-black py-0.5 px-1' },
      { text: '', className: 'border border-black py-0.5 px-1' },
      { text: '', className: 'border border-black p-1 text-center' },
      { text: '', className: 'border border-black p-1 text-center' },
    ],
    [
      { text: 'Planned Gate pass', rowSpan: 2, className: 'border border-black py-0.5 px-1' },
      { text: 'Depute operator on station of same skill', className: 'border border-black py-0.5 px-1' },
      { text: '', className: 'border border-black p-1 text-center' },
      { text: 'Setup Approval', className: 'border border-black p-1 text-center font-semibold' },
      { text: 'Containment Action', className: 'border border-black p-1 text-center font-semibold' },
      { text: '', className: 'border border-black py-0.5 px-1' },
      { text: '', className: 'border border-black py-0.5 px-1' },
      { text: '', className: 'border border-black p-1 text-center' },
      { text: '', className: 'border border-black p-1 text-center' },
      { text: '', className: 'border border-black p-1 text-center' },
      { text: '', className: 'border border-black py-0.5 px-1' },
      { text: '', className: 'border border-black py-0.5 px-1' },
      { text: '', className: 'border border-black p-1 text-center' },
      { text: '', className: 'border border-black p-1 text-center' },
    ],
    [
      { text: 'In case of less skill- a) less skill associates can produce parts under supervision of expert', className: 'border border-black py-0.5 px-1' },
      { text: 'OJT', className: 'border border-black p-1 text-center font-semibold' },
      { text: 'Setup Approval', className: 'border border-black p-1 text-center font-semibold' },
      { text: 'Containment Action', className: 'border border-black p-1 text-center font-semibold' },
      { text: '', className: 'border border-black py-0.5 px-1' },
      { text: '', className: 'border border-black py-0.5 px-1' },
      { text: '', className: 'border border-black p-1 text-center' },
      { text: '', className: 'border border-black p-1 text-center' },
      { text: '', className: 'border border-black p-1 text-center' },
      { text: '', className: 'border border-black py-0.5 px-1' },
      { text: '', className: 'border border-black py-0.5 px-1' },
      { text: '', className: 'border border-black p-1 text-center' },
      { text: '', className: 'border border-black p-1 text-center' },
    ],
  ],
  notes: [
    {
      term: '* Retro parts:',
      definition: 'Retro parts are the parts which are already produced when we come to know of change in process like m/c breakdown, poka yoke failures etc.',
    },
    {
      term: '* Containment parts:',
      definition: 'Containment parts are the parts produced after change (ex. Part produced by lower operator, part produced at time of poka yoke bypass)',
    },
  ],
};

const BREAK_PATTERN = /(?:<br\s*\/?>|<\/br>|\n)/gi;

function renderHeaderContent(rawText) {
  if (!rawText) return '';
  const parts = String(rawText).split(BREAK_PATTERN);
  if (parts.length === 1) return parts[0];
  return (
    <span className="inline-block leading-tight text-center">
      {parts.map((part, idx) => (
        <React.Fragment key={idx}>
          {part}
          {idx < parts.length - 1 && <br />}
        </React.Fragment>
      ))}
    </span>
  );
}

function getHeaderClassName(header) {
  let classes = 'border border-black py-0.5 px-1 text-center ';
  if (header.className) classes += header.className;
  if (header.width) classes += ` ${header.width}`;

  const plainText = (header.text || '').replace(/<[^>]*>/g, '').trim();
  if (plainText === 'Sr.no' || plainText === 'Sr. No.') {
    classes += ' w-10 min-w-[36px] max-w-[48px]';
  } else if (plainText === 'Part No.') {
    classes += ' w-16 min-w-[60px] max-w-[110px]';
  } else if (plainText === 'Lot No.') {
    classes += ' w-14 min-w-[50px] max-w-[95px]';
  } else if (plainText === 'Circuit No.') {
    classes += ' w-16 min-w-[60px] max-w-[100px]';
  } else if (plainText === 'Produced Qty.' || plainText === 'NG Qty.') {
    classes += ' w-12 min-w-[46px] max-w-[65px]';
  } else if (plainText === 'Remarks') {
    classes += ' w-20 min-w-[70px] max-w-[130px]';
  } else if (plainText === 'Process Owner') {
    classes += ' w-20 min-w-[75px] max-w-[110px]';
  }
  return classes;
}

export function Cnc5MHeaderRows({ headers = [] }) {
  return headers.map((row, rowIndex) => (
    <tr key={rowIndex}>
      {row.map((header, colIndex) => (
        <th
          key={colIndex}
          colSpan={header.colSpan}
          rowSpan={header.rowSpan}
          className={getHeaderClassName(header)}
        >
          {header.isSplit ? (
            <div className="flex flex-col h-full min-h-[40px]">
              {header.splitLabels?.map((label, idx) => (
                <div
                  key={idx}
                  className={`flex-1 flex items-center justify-center ${
                    idx < header.splitLabels.length - 1 ? 'border-b border-black' : ''
                  }`}
                >
                  {label}
                </div>
              ))}
            </div>
          ) : (
            renderHeaderContent(header.text)
          )}
        </th>
      ))}
    </tr>
  ));
}

export function Cnc5MChangeTypeTable({ config = DEFAULT_CHANGE_TYPE_CONFIG }) {
  const notes = config.notes || [];
  return (
    <div className="mt-8 border-2 border-black">
      <table className="w-full border-collapse text-xs">
        <thead>
          <tr>
            <th colSpan={100} className="border border-black bg-gray-100 p-1.5 text-left font-bold text-xs">
              {config.title}
            </th>
          </tr>
        </thead>
        <tbody className="text-xs leading-normal">
          {(config.rows || []).map((row, rowIndex) => (
            <tr key={rowIndex}>
              {row.map((cell, cellIndex) => (
                <td key={cellIndex} rowSpan={cell.rowSpan} colSpan={cell.colSpan} className={cell.className}>
                  {cell.text}
                </td>
              ))}
              {rowIndex === 0 && notes.length > 0 && (
                <td rowSpan={config.rows.length} className="border border-black p-1.5 align-top bg-slate-50/50">
                  <div className="space-y-1.5">
                    {notes.map((note, noteIndex) => (
                      <div key={noteIndex}>
                        <span className="font-bold underline">{note.term}</span>
                        <p className="mt-0.5 italic">{note.definition}</p>
                      </div>
                    ))}
                  </div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
