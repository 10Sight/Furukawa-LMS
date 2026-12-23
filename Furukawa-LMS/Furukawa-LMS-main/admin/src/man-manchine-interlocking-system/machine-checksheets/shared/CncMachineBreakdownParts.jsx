import React from 'react';

export function CncMachine5MFooterTables() {
  return (
    <div className="mt-6 flex flex-col gap-5 text-[11px] leading-snug w-full">
      {/* Table 1: 5M Change type: Machine */}
      <div className="border-2 border-black w-full">
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th colSpan={17} className="border border-black bg-gray-100 px-2 py-1 text-left font-bold text-xs">
                5M Change type: Machine
              </th>
            </tr>
          </thead>
          <tbody>
            {/* Row 1 */}
            <tr>
              <td rowSpan={6} className="border border-black p-1.5 text-center font-bold align-middle bg-slate-50 w-24">
                Expected Change (Planned)
              </td>
              <td rowSpan={3} className="border border-black p-1.5 align-middle w-36">
                M/C / Dia under Preventive maintenance/periodic maintenance
              </td>
              <td className="border border-black p-1">
                Production shifted to other m/c (Same capacity where the part has been produced earlier).
              </td>
              <td className="border border-black p-1 text-center font-semibold w-24">Set up Approval</td>
              <td className="border border-black p-1 text-center w-24" />
              <td rowSpan={6} className="border border-black p-1.5 text-center font-bold align-middle bg-slate-50 w-24">
                Un-expected Change (Un-planned)
              </td>
              <td rowSpan={3} className="border border-black p-1.5 align-middle w-32">
                Break down of M/C, Equipment, Jig &amp; Fixture
              </td>
              <td className="border border-black p-1">
                Production shifted to other m/c (Same capacity where the part has been produced earlier).
              </td>
              <td className="border border-black p-1 text-center font-semibold w-20">Set up approval</td>
              <td className="border border-black p-1 text-center font-semibold w-20">Retroactive check</td>
              <td className="border border-black p-1 text-center w-20" />
              <td rowSpan={6} className="border border-black p-1.5 text-center font-bold align-middle bg-slate-50 w-20">
                Abnormal Condition
              </td>
              <td className="border border-black p-1">Instrument Out of Calibration / NG during calibration</td>
              <td className="border border-black p-1">
                1. Inspection to be stopped
                <br />
                2. Submit to lab &amp; issue ok calibrated instrument.
              </td>
              <td className="border border-black p-1 text-center font-semibold w-16">Set up</td>
              <td className="border border-black p-1 text-center font-semibold w-24">Retroactive check</td>
              <td rowSpan={6} className="border border-black p-2 align-top bg-slate-50/50 w-64 text-[10px]">
                <p className="mb-1">
                  <strong>* Retro parts</strong> are the parts which are already produced when we come to know of change in process like m/c breakdown, poka yoke failures etc.
                </p>
                <p className="mb-1">
                  <strong>* Containment parts</strong> are the parts produced after change (ex. Part produced by lower operator, part produce at time of poka yoke bypass)
                </p>
                <p className="mb-0">
                  <strong>* If any difficulty</strong> during set up by operator and maintenance change any spare part then machine run after set up approval (5M with set up)
                </p>
              </td>
            </tr>
            {/* Row 2 */}
            <tr>
              <td className="border border-black p-1">Production shifted to higher capacity m/c</td>
              <td className="border border-black p-1 text-center font-semibold">Set up Approval</td>
              <td className="border border-black p-1 text-center font-semibold">Containment Action</td>
              <td className="border border-black p-1">M/C Restart after temporary repairs</td>
              <td className="border border-black p-1 text-center font-semibold">Set up approval</td>
              <td className="border border-black p-1 text-center font-semibold">Retroactive check</td>
              <td className="border border-black p-1 text-center font-semibold">Containment Action</td>
              <td className="border border-black p-1">Power failure</td>
              <td className="border border-black p-1">Operator inform to supervisor, restart the m/c</td>
              <td className="border border-black p-1 text-center font-semibold">Set up</td>
              <td className="border border-black p-1 text-center font-semibold">Retroactive check</td>
            </tr>
            {/* Row 3 */}
            <tr>
              <td className="border border-black p-1">Production shifted to lower capacity m/c</td>
              <td className="border border-black p-1 text-center font-semibold">Set up Approval</td>
              <td className="border border-black p-1 text-center font-semibold">Containment Action</td>
              <td className="border border-black p-1">Production shifted to Higher / lower capacity m/c</td>
              <td className="border border-black p-1 text-center font-semibold">Set up approval</td>
              <td className="border border-black p-1 text-center font-semibold">Retroactive check</td>
              <td className="border border-black p-1 text-center font-semibold">Containment Action</td>
              <td className="border border-black p-1">Poka yoke not working</td>
              <td className="border border-black p-1">
                1. Validate the poka-yoke
                <br />
                2. Rejected part should be used for validate.
              </td>
              <td className="border border-black p-1 text-center font-semibold">Set up</td>
              <td className="border border-black p-1 text-center font-semibold">Retroactive check</td>
            </tr>
            {/* Row 4 */}
            <tr>
              <td rowSpan={3} className="border border-black p-1.5 align-middle">
                Tool / Machine part change (For ex. After life over)
              </td>
              <td className="border border-black p-1">Start machine after set up</td>
              <td className="border border-black p-1 text-center font-semibold">Set up Approval</td>
              <td className="border border-black p-1" />
              <td className="border border-black p-1">Machine parameter of out of spec.</td>
              <td className="border border-black p-1">
                Stop production and re-start the production after resetting the parameter
              </td>
              <td className="border border-black p-1 text-center font-semibold">Set up approval</td>
              <td className="border border-black p-1 text-center font-semibold">Retroactive check</td>
              <td className="border border-black p-1" />
              <td className="border border-black p-1">Noise level high</td>
              <td className="border border-black p-1">
                Stop production &amp; restart production after rectifying the noise of m/c.
              </td>
              <td className="border border-black p-1 text-center font-semibold">Set up</td>
              <td className="border border-black p-1 text-center font-semibold">Retroactive check</td>
            </tr>
            {/* Row 5 */}
            <tr>
              <td className="border border-black p-1" />
              <td className="border border-black p-1" />
              <td className="border border-black p-1" />
              <td className="border border-black p-1">Checking fixture breakdown</td>
              <td className="border border-black p-1">Stop the production and start after correction</td>
              <td className="border border-black p-1 text-center font-semibold">Set up approval</td>
              <td className="border border-black p-1 text-center font-semibold">Retroactive check</td>
              <td className="border border-black p-1" />
              <td className="border border-black p-1">Air pressure low / high</td>
              <td className="border border-black p-1">
                Stop production &amp; restart production after correction in air pressure.
              </td>
              <td className="border border-black p-1 text-center font-semibold">Set up</td>
              <td className="border border-black p-1 text-center font-semibold">Retroactive check</td>
            </tr>
            {/* Row 6 */}
            <tr>
              <td className="border border-black p-1" />
              <td className="border border-black p-1" />
              <td className="border border-black p-1" />
              <td className="border border-black p-1">Break down related to IT system</td>
              <td className="border border-black p-1">Stop working on station till correction</td>
              <td className="border border-black p-1 text-center font-semibold">Set up approval</td>
              <td className="border border-black p-1" />
              <td className="border border-black p-1" />
              <td className="border border-black p-1" />
              <td className="border border-black p-1" />
              <td className="border border-black p-1" />
              <td className="border border-black p-1" />
            </tr>
          </tbody>
        </table>
      </div>

      {/* Table 2: 5M Recording matrix */}
      <div className="border-2 border-black w-full">
        <table className="w-full border-collapse text-center">
          <thead>
            <tr>
              <th colSpan={20} className="border border-black bg-gray-100 px-2 py-1 text-left font-bold text-xs">
                5M Recording matrix in case of production shifted to other M/C during PM OR Breakdown.
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td rowSpan={4} className="border border-black p-1.5 font-bold bg-slate-50">KOMAX-252</td>
              <td className="border border-black p-1">KOMAX-253</td>
              <td className="border border-black p-1">Setup approval</td>
              <td className="border border-black p-1">N/R</td>
              <td rowSpan={4} className="border border-black p-1.5 font-bold bg-slate-50">KOMAX-253</td>
              <td className="border border-black p-1">KOMAX-252</td>
              <td className="border border-black p-1">Setup approval</td>
              <td className="border border-black p-1">N/R</td>
              <td rowSpan={4} className="border border-black p-1.5 font-bold bg-slate-50">TRD-301</td>
              <td className="border border-black p-1">KOMAX-252</td>
              <td className="border border-black p-1">Setup approval</td>
              <td className="border border-black p-1">Containment Action</td>
              <td rowSpan={4} className="border border-black p-1.5 font-bold bg-slate-50">TRD-411</td>
              <td className="border border-black p-1">KOMAX-252</td>
              <td className="border border-black p-1">Setup approval</td>
              <td className="border border-black p-1">Containment Action</td>
              <td rowSpan={4} className="border border-black p-1.5 font-bold bg-slate-50">TRD411F (.13)</td>
              <td className="border border-black p-1">TRD-301</td>
              <td className="border border-black p-1">Setup approval</td>
              <td className="border border-black p-1">Containment Action</td>
            </tr>
            <tr>
              <td className="border border-black p-1">TRD-441</td>
              <td className="border border-black p-1">Setup approval</td>
              <td className="border border-black p-1">Containment Action</td>
              <td className="border border-black p-1">TRD-441</td>
              <td className="border border-black p-1">Setup approval</td>
              <td className="border border-black p-1">Containment Action</td>
              <td className="border border-black p-1">KOMAX-253</td>
              <td className="border border-black p-1">Setup approval</td>
              <td className="border border-black p-1">Containment Action</td>
              <td className="border border-black p-1">KOMAX-253</td>
              <td className="border border-black p-1">Setup approval</td>
              <td className="border border-black p-1">Containment Action</td>
              <td className="border border-black p-1" />
              <td className="border border-black p-1" />
              <td className="border border-black p-1" />
            </tr>
            <tr>
              <td className="border border-black p-1">TRD-301</td>
              <td className="border border-black p-1">Setup approval</td>
              <td className="border border-black p-1">Containment Action</td>
              <td className="border border-black p-1">TRD-301</td>
              <td className="border border-black p-1">Setup approval</td>
              <td className="border border-black p-1">Containment Action</td>
              <td className="border border-black p-1">TRD-411</td>
              <td className="border border-black p-1">Setup approval</td>
              <td className="border border-black p-1">N/R</td>
              <td className="border border-black p-1">TRD-301</td>
              <td className="border border-black p-1">Setup approval</td>
              <td className="border border-black p-1">N/R</td>
              <td className="border border-black p-1" />
              <td className="border border-black p-1" />
              <td className="border border-black p-1" />
            </tr>
            <tr>
              <td className="border border-black p-1">Manual</td>
              <td className="border border-black p-1">Setup approval</td>
              <td className="border border-black p-1">Containment Action</td>
              <td className="border border-black p-1">Manual</td>
              <td className="border border-black p-1">Setup approval</td>
              <td className="border border-black p-1">Containment Action</td>
              <td className="border border-black p-1">Manual</td>
              <td className="border border-black p-1">Setup approval</td>
              <td className="border border-black p-1">Containment Action</td>
              <td className="border border-black p-1">Manual</td>
              <td className="border border-black p-1">Setup approval</td>
              <td className="border border-black p-1">Containment Action</td>
              <td className="border border-black p-1" />
              <td className="border border-black p-1" />
              <td className="border border-black p-1" />
            </tr>
          </tbody>
        </table>
      </div>

      {/* Document Footer */}
      <div className="flex flex-wrap justify-between items-center px-2 pt-1 border-t border-black font-bold text-xs">
        <span>FRM-WH-QA-241</span>
        <span>Rev. No: 02</span>
        <span>Rev Date: 27.01.2023</span>
        <span>PG No: 1 of 7</span>
      </div>
    </div>
  );
}

