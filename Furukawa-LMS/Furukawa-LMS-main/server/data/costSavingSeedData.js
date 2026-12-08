export const COST_SAVING_2026_SECTIONS = [
  {
    department: "HR",
    items: [
      { srNo: "1.1", item: "Legal advisor cost reduction (0.042 MINR to 0.025 MINR)", inv: "0", totalPlan: "", plan: Array(12).fill("0.017"), actual: Array(10).fill("0.017") },
      { srNo: "1.2", item: "Recruitment vendor service charge reduction 8.33 % to 7.85 %", inv: "0", totalPlan: "", plan: [], actual: [] },
      { srNo: "1.3", item: "Safety Shoes Price reduction", inv: "0", totalPlan: "", plan: ["0.003"], actual: ["0.00", "0.01", "0.00", "0.00", "0.020", "0.01", "0.01", "0.00", "0.00", "0.00"] },
      { srNo: "1.4", item: "NAPS/ DVOC/ BOVOC/ NATS increase head count w.r.t to budget", inv: "0", totalPlan: "", plan: Array(12).fill("0.07"), actual: ["0.08", "0.15", "0.12", "0.07", "0.07", "0.17", "0.08", "0.18", "0.28", "0.30"] },
      { srNo: "1.5", item: "ELI Scheme Registered", inv: "0", totalPlan: "", plan: [], actual: [] },
    ],
    deptMonthly: {
      plan: ["0.093", "0.090", "0.090", "0.090", "0.090", "0.090", "0.090", "0.09", "0.09", "0.09", "0.090", "0.090"],
      actual: ["0.098", "0.177", "0.137", "0.087", "0.112", "0.195", "0.107", "0.196", "0.299", "0.321", "", ""],
    },
    deptCum: {
      plan: ["0.093", "0.183", "0.273", "0.363", "0.453", "0.543", "0.633", "0.723", "0.813", "0.903", "0.993", "1.083"],
      actual: ["0.098", "0.275", "0.412", "0.499", "0.610", "0.806", "0.912", "1.108", "1.408", "1.728", "1.728", "1.728"],
    },
  },
  {
    department: "Maintenance",
    items: [
      { srNo: "2.1", item: "Spare Cost negotiation- Maintenance", inv: "0", totalPlan: "0.01", plan: ["0.01", "0.06", "0.06", "0.05", "0.02", "0.02", "0.02", "0.02", "0.01", "0.01", "0.01", "0.010"], actual: ["", "0.054", "0.070", "0.115", "0.157", "0.125", "0.000", "0.031", "0.003", "0.003", "0.075"] },
      { srNo: "2.2", item: "Spare localization", inv: "0", totalPlan: "", plan: ["", "", "0.02", "0.02", "0.04", "0.00", "0.04", "0.02", "0.02", "0.02", "0.02", "0.00"], actual: ["", "", "0.033", "0.046", "0.000", "0.00", "0.129", "0.00", "0.00", "0.00", "0.000"] },
      { srNo: "2.3", item: "Manual to Auto Seal Transfer C-YPS-BR", inv: "0.04", totalPlan: "", plan: ["", "", "", "0.07", "0.07", "0.07", "0.07", "0.07", "0.07", "0.07", "0.07", "0.07"], actual: ["", "", "", "0.00", "0.070", "0.070", "0.070", "0.070", "0.070", "0.070", "0.070"] },
      { srNo: "2.4", item: "Double VS cutting on Tube-Cutting machine", inv: "0.04", totalPlan: "", plan: ["", "", "0.06", "0.06", "0.06", "0.06", "0.06", "0.06", "0.06", "0.06", "0.06", "0.06"], actual: ["", "", "0.06", "0.06", "0.060", "0.060", "0.060", "0.060", "0.060", "0.060", "0.060"] },
      { srNo: "2.5", item: "Accessories wire cutting on trainning machine-Gamma 252 (Speacker harness)", inv: "0", totalPlan: "", isRed: true, plan: ["", "", "0.02", "0.02", "0.02", "0.02", "0.02", "0.02", "0.02", "0.02", "0.02", "0.02"], actual: ["", "", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00"] },
      { srNo: "2.6", item: "CAPEX Budget Saving", inv: "0", totalPlan: "", plan: ["", "", "", "", "", "", "", "", "0.10", "", "", "0.04"], actual: ["", "", "", "", "", "", "0.120", "0.00", "0.00", "0.00", "0.00"] },
    ],
    deptMonthly: {
      plan: ["0.010", "0.164", "0.233", "0.243", "0.173", "0.213", "0.193", "0.293", "0.193", "0.183", "0.163", "0.057"],
      actual: ["0.054", "0.163", "0.221", "0.287", "0.255", "0.379", "0.161", "0.133", "0.133", "0.205", "", ""],
    },
    deptCum: {
      plan: ["0.010", "0.174", "0.407", "0.650", "0.822", "1.035", "1.228", "1.521", "1.704", "1.887", "2.050", "2.107"],
      actual: ["0.054", "0.217", "0.438", "0.725", "0.980", "1.358", "1.519", "1.652", "1.785", "1.990", "1.990", "1.990"],
    },
  },
  {
    department: "Utility",
    items: [
      { srNo: "2.7", item: "Spare Cost negotiation- Utility", inv: "0", totalPlan: "0.174", plan: ["0.012", "0.015", "0.015", "0.015", "0.015", "0.015", "0.015", "0.015", "0.015", "0.015", "0.015", "0.012"], actual: ["0.015", "0.014", "0.028", "0.025", "0.028", "0.028", "0.016", "0.073", "0.021", "0.014"] },
      { srNo: "2.8", item: "AMC Cost reduction", inv: "0", totalPlan: "0.091", plan: ["0.000", "0.030", "0.020", "0.010", "0.005", "0.006", "0.000", "0.015", "0.000", "0.005", "0.000", "0.000"], actual: ["", "0.016", "0.022", "0.000", "0.000", "0.032", "0.000", "0.008", "0.000", "0.005"] },
      { srNo: "2.9", item: "LED Tube light Wattage Reduction (200Nos.)", inv: "0.27", totalPlan: "0.069", plan: ["", "", "0.007", "0.007", "0.007", "0.007", "0.007", "0.007", "0.007", "0.007", "0.007", "0.007"], actual: ["", "", "0.000", "0.000", "0.000", "0.000", "0.000", "0.000", "0.000", "0.003"] },
      { srNo: "2.10", item: "Air Washer (2 Nos) Energy Effceancy Motor", inv: "0.058", totalPlan: "0.140", plan: ["", "", "0.020", "0.020", "0.020", "0.020", "0.020", "0.020", "0.020", "0.000"], actual: ["", "", "0.000", "0.000", "0.012", "0.022", "0.026", "0.028", "0.027", "0.017"] },
      { srNo: "2.11", item: "Saving from capex items", inv: "0", totalPlan: "0.350", plan: ["", "", "", "", "", "0.150", "", "", "", "", "0.200"], actual: ["", "", "", "", "", "0.156"] },
    ],
    deptMonthly: {
      plan: ["0.012", "0.045", "0.062", "0.052", "0.047", "0.198", "0.042", "0.057", "0.042", "0.027", "0.222", "0.219"],
      actual: ["0.015", "0.031", "0.050", "0.025", "0.040", "0.238", "0.042", "0.109", "0.048", "0.039", "", ""],
    },
    deptCum: {
      plan: ["0.012", "0.057", "0.119", "0.171", "0.218", "0.415", "0.457", "0.514", "0.556", "0.583", "0.805", "1.024"],
      actual: ["0.015", "0.046", "0.096", "0.121", "0.161", "0.399", "0.441", "0.550", "0.598", "0.637", "0.637", "0.637"],
    },
  },
  {
    department: "C&C",
    items: [
      { srNo: "3.1", item: "High Running Wires Convert in to Wire Spool (JPH Increase)", inv: "1.12", totalPlan: "1.211", plan: Array(12).fill("0.101"), actual: ["0.087", "0.087", "0.087", "0.087", "0.035", "0.035", "0.087", "0.087", "0.087", "0.087"] },
      { srNo: "3.2", item: "Wire Seal Insertion to be Done by Seal Track instead of Hand (Manpower Saving)", inv: "0.05", totalPlan: "0.519", plan: ["", "", ...Array(10).fill("0.051")], actual: [] },
      { srNo: "3.3", item: "2 & 3 MM Wire Scrap Reduction Through Wire Spool Implementation", inv: "0", totalPlan: "1.330", plan: Array(12).fill("0.111"), actual: ["0.131", "0.131", "0.142", "0.135", "0.130", "0.135", "0.130", "0.113", "0.115", "0.113"] },
      { srNo: "3.4", item: "5 Indirect Manpower Reduce from C&C", inv: "0", totalPlan: "1.038", plan: Array(12).fill("0.085"), actual: ["0.121", "0.121", "0.121", "0.138", "0.138", "0.000", "0.085", "0.085", "0.085", "0.085"] },
      { srNo: "3.5", item: "Rubber Band Design to be change", inv: "0", totalPlan: "", plan: [], actual: [] },
      { srNo: "3.6", item: "Consider WIP reduction in C&C and Sikakari area (Interest saving consider in cost saving)", inv: "0", totalPlan: "", plan: [], actual: [] },
      { srNo: "3.7", item: "Manpower reduction - Rolling process (2 Manpower)", inv: "0", totalPlan: "", plan: [], actual: ["", "", "", "", "", "0.052", "0.052", "0.052", "0.052", "0.052"] },
      { srNo: "3.8", item: "Space saving - Rolling, Joint crimping & Resistance welding process", inv: "0", totalPlan: "", plan: [], actual: [] },
    ],
    deptMonthly: {
      plan: ["0.297", "0.297", "0.348", "0.348", "0.348", "0.348", "0.348", "0.348", "0.348", "0.348", "0.348", "0.348"],
      actual: ["0.338", "0.338", "0.350", "0.360", "0.303", "0.222", "0.353", "0.336", "0.338", "0.336", "", ""],
    },
    deptCum: {
      plan: ["0.297", "0.593", "0.941", "1.289", "1.637", "1.984", "2.332", "2.680", "3.027", "3.375", "3.723", "4.070"],
      actual: ["0.338", "0.676", "1.026", "1.385", "1.688", "1.910", "2.263", "2.599", "2.938", "3.274", "3.274", "3.274"],
    },
  },
  {
    department: "Assembly",
    items: [
      { srNo: "4.1", item: "In- Direct manpower optimization (06 Manpower)", inv: "0", totalPlan: "", plan: ["", ...Array(11).fill("0.104")], actual: ["", "", ...Array(6).fill("0.100"), "0.1", "0.1"] },
      { srNo: "4.2", item: "Paper Saving Both side printing use of FRM-WH-PR-203 & Tube cutting BOM.", inv: "0", totalPlan: "", plan: Array(12).fill("0.017"), actual: ["0", ...Array(9).fill("0.014")] },
      { srNo: "4.3", item: "Scarp Reduction - Air bag", inv: "0", totalPlan: "", plan: [], actual: ["", "", "", "", "", "", "0.004", "0.012", "0.012", "0.012"] },
      { srNo: "4.4", item: "Scarp Reduction -Tube cutting Start from Aug'26", inv: "0", totalPlan: "", plan: [], actual: ["", "", "", "", "", "", "", "0.003", "0.010", "0.010"] },
      { srNo: "4.5", item: "Productivity improvement (Small yhb)", inv: "", totalPlan: "", isGreenBg: true, plan: ["", "", "", "", "", "", ...Array(6).fill("0.035")], actual: ["", "", "", "0.03", "0.03", "0.03", "0.03", "0.03", "0.03", "0.03"] },
    ],
    deptMonthly: {
      plan: ["0.017", "0.121", "0.121", "0.121", "0.121", "0.121", "0.156", "0.156", "0.156", "0.156", "0.156", "0.156"],
      actual: ["0.000", "0.014", "0.149", "0.149", "0.149", "0.149", "0.153", "0.164", "0.174", "0.174", "", ""],
    },
    deptCum: {
      plan: ["0.017", "0.138", "0.259", "0.379", "0.500", "0.621", "0.777", "0.933", "1.089", "1.244", "1.400", "1.556"],
      actual: ["0.000", "0.014", "0.163", "0.311", "0.460", "0.608", "0.761", "0.925", "1.099", "1.273", "", ""],
    },
  },
  {
    department: "QA",
    items: [
      { srNo: "5.1", item: "In- Direct manpower optimization -YED (Assy QC) (Process merging twist wire and optional process) +2", inv: "0", totalPlan: "", plan: ["", "", "0.035", "0.035", "0.035", "0.035", "0.070", "0.070", "0.070", "0.070", "0.070", "0.070"], actual: ["", "", ...Array(8).fill("0.069")] },
      { srNo: "5.2", item: "Marker Consumption reduction by minimize Visual Inspection Marking. (Assy QC)", inv: "", totalPlan: "", plan: ["", "", ...Array(10).fill("0.009")], actual: ["", "", "0.009", "0.009", "0.009", "0.009", "0.012", "0.012", "0.012", "0.012"] },
      { srNo: "5.3", item: "A3 & A4 paper Consumption reduce through check Aids in existing system. (Assy QC)", inv: "", totalPlan: "", plan: ["", ...Array(11).fill("0.002")], actual: ["", ...Array(9).fill("0.002")] },
      { srNo: "5.4", item: "5% spare consuamble item reduction (PI)", inv: "", totalPlan: "", plan: ["", "", "", ...Array(9).fill("0.001")], actual: ["", "", "", ...Array(7).fill("0.001")] },
      { srNo: "5.5", item: "Shot Control Management merzing with PM to reduce scrap (QA Lab)", inv: "", totalPlan: "", plan: ["", ...Array(11).fill("0.005")], actual: ["", "", ...Array(8).fill("0.005")] },
      { srNo: "5.6", item: "CFA cut circuit wire used for HVT testing (C&C)", inv: "", totalPlan: "", plan: Array(12).fill("0.002"), actual: ["0.002", "0.002", "0.001", "0.001", "0.001", "0.001", "0.001", "0.001", "0.001", "0.001"] },
      { srNo: "5.7", item: "Layout (Dimension Inspection) Child part reuse (PI)", inv: "", totalPlan: "", plan: [], actual: [] },
      { srNo: "5.8", item: "A4 paper saving to digitalization form (QA Lab)", inv: "", totalPlan: "", plan: Array(12).fill("0.004"), actual: Array(10).fill("0.004") },
      { srNo: "5.9", item: "Soft Tape testing plan reduce (PI)", inv: "", totalPlan: "", plan: Array(12).fill("0.002"), actual: Array(10).fill("0.002") },
      { srNo: "5.10", item: "Finger sensor battery reduction (C&C)", inv: "", totalPlan: "", isRed: true, plan: [], actual: [] },
      { srNo: "5.11", item: "Digital pressure gauge in house calibration start (PI)", inv: "", totalPlan: "", isRed: true, plan: [], actual: [] },
      { srNo: "5.12", item: "Pull Force in house calibration start (PI)", inv: "", totalPlan: "", isRed: true, plan: [], actual: [] },
      { srNo: "5.13", item: "Set up entry format change A3 to A4 (C&C)", inv: "0", totalPlan: "", plan: ["", "", "", "", "", "", ...Array(6).fill("0.0900")], actual: ["", "", "", "", "", "", ...Array(4).fill("0.0027")] },
      { srNo: "5.14", item: "Poke-Yoke verification merge with maintenance team and verification done in lunch time (C&C)", inv: "0", totalPlan: "", plan: Array(12).fill("0.026"), actual: Array(10).fill("0.026") },
      { srNo: "5.15", item: "Enlarge terminal setup sample reduce", inv: "", totalPlan: "", isRed: true, plan: ["", "", "", "", "", "", "", "", "0.005"], actual: [] },
      { srNo: "5.16", item: "In-Direct Manpower Optimization (Bumper)", inv: "0", totalPlan: "", plan: [], actual: ["", "", "", "", "", ...Array(5).fill("0.068")] },
      { srNo: "5.17", item: "Terminal reuse for training and SPD (PI)", inv: "0", totalPlan: "", plan: ["", "", "", "", "0.070"], actual: ["", "", "", "", "0.070"] },
      { srNo: "5.18", item: "Rolling process manpower reduction", inv: "0", totalPlan: "", plan: [], actual: ["", "", "", "", "", ...Array(5).fill("0.030")] },
    ],
    deptMonthly: {
      plan: ["0.034", "0.041", "0.085", "0.156", "0.086", "0.086", "0.211", "0.211", "0.216", "0.211", "0.211", "0.211"],
      actual: ["0.034", "0.036", "0.118", "0.189", "0.119", "0.217", "0.223", "0.223", "0.223", "0.223", "", ""],
    },
    deptCum: {
      plan: ["0.034", "0.074", "0.159", "0.315", "0.401", "0.488", "0.699", "0.910", "1.126", "1.337", "1.549", "1.760"],
      actual: ["0.034", "0.070", "0.189", "0.378", "0.497", "0.714", "0.937", "1.160", "1.382", "1.605", "", ""],
    },
  },
  {
    department: "Store",
    items: [
      { srNo: "6.1", item: "A4 paper reuse saving by reducing Kanban slip printing", inv: "0", totalPlan: "", plan: Array(12).fill("0.0015"), actual: Array(10).fill("0.0015") },
      { srNo: "6.2", item: "Negotiate with scrap vendor for Brass and Copper scrap price comparison on behalf or market price", inv: "0", totalPlan: "", plan: ["", "", "", ...Array(9).fill("0.010")], actual: ["", "", "0.000", "0.000", "0.275", "-", "0.160", "0.119", "0.194", "-"] },
      { srNo: "6.3", item: "Manpower reduction by shifting high running parts from kitting to Kanban", inv: "0", totalPlan: "", plan: ["", ...Array(11).fill("0.017")], actual: ["", "", "0.015", "0", "0", "0", "0", "0", "0", "0"] },
      { srNo: "6.4", item: "Negotiate with stationary and consumable items", inv: "0", totalPlan: "", plan: ["", "", "", ...Array(9).fill("0.0025")], actual: ["", "", "", ...Array(7).fill("0")] },
      { srNo: "6.5", item: "Resue of corrugated box for soft tape for Ajeet", inv: "", totalPlan: "", plan: ["", ...Array(11).fill("0.0012")], actual: ["", "", "", "", "0", "0", "0.000", "0.000", "0.000", "0.000"] },
      { srNo: "6.6", item: "Resue of corrugated box for tapes 32588", inv: "", totalPlan: "", plan: ["", ...Array(11).fill("0.001")], actual: ["", "", "", "", ...Array(6).fill("0")] },
      { srNo: "6.7", item: "Returnable Plastic roll can be used for wires coils from Malhotra and Finolex", inv: "", totalPlan: "", plan: ["", "", "", ...Array(9).fill("0.006")], actual: ["", "", "", "0.006", "0.006", "-", "-", "-"] },
      { srNo: "6.8", item: "Single part at one pallet in supply from Finolex", inv: "0", totalPlan: "", plan: ["", "", "", "", "", "", "0.017", "0.017", "0.017"], actual: ["", "", "", "", "", "", "-", "-"] },
      { srNo: "6.9", item: "Single part code at one pallet in supply from FAS", inv: "0", totalPlan: "", plan: ["", "", "", "", ...Array(8).fill("0.033")], actual: ["", "", "", "", "-", "0", "-", "-", "0.000", "0.000"] },
      { srNo: "6.10", item: "Negotiate with scrap vendor for regular scrap price comparison on behalf or market price", inv: "0", totalPlan: "", plan: ["0.008", ...Array(11).fill("0.011")], actual: ["0.009", "0.010", "0.013", "0.013", "0.013", "0.013", "-", "-", "0.000", "0.000"] },
      { srNo: "6.11", item: "Negotiate with vendor for hoist on behalf of market price against budget 2026", inv: "0", totalPlan: "", plan: ["", "0.2"], actual: ["", "", "0.185"] },
      { srNo: "6.12", item: "Reuse of corrugated boxes for DAIWA", inv: "0", totalPlan: "", plan: ["", "", ...Array(10).fill("0.015")], actual: ["", "", "", "", "", "", "-", "-", "0.000", "0.000"] },
      { srNo: "6.13", item: "Additional Projects", inv: "", totalPlan: "", plan: ["", "", "", "", "", "", "", "", "0.040", "0.040", "0.040"], actual: ["", "", "", "", "", "", "", "", "0.000", "0.000"] },
    ],
    deptMonthly: {
      plan: ["0.010", "0.232", "0.047", "0.066", "0.099", "0.099", "0.116", "0.116", "0.156", "0.139", "0.139", "0.099"],
      actual: ["0.011", "0.012", "0.215", "0.021", "0.296", "0.015", "0.162", "0.121", "0.196", "0.002", "", ""],
    },
    deptCum: {
      plan: ["0.010", "0.241", "0.288", "0.354", "0.453", "0.552", "0.668", "0.783", "0.939", "1.078", "1.217", "1.316"],
      actual: ["0.011", "0.022", "0.237", "0.258", "0.554", "0.569", "0.731", "0.851", "1.047", "1.048", "", ""],
    },
  },
  {
    department: "FG",
    items: [
      { srNo: "7.1", item: "Packing cost redusction w.r.t to budget", inv: "0", totalPlan: "0.720", plan: Array(12).fill("0.060"), actual: ["0.000", "0.460", "", "0.138", "0.121", "0.245", "0.124", "0.118", "0.124", "0.118"] },
      { srNo: "7.2", item: "Transportation cost redusction w.r.t to budget", inv: "0", totalPlan: "0.480", plan: Array(12).fill("0.040"), actual: ["0.000", "0.040", "", "0.069", "0.068", "0.113", "0.074", "-0.010", "0.025", "-0.020"] },
      { srNo: "7.3", item: "New Bin Purchase cost saving w.r.t to budget", inv: "0", totalPlan: "0.360", plan: Array(12).fill("0.030"), actual: ["0.000", "0.010", "", "0.004", "0.030", "0.036", "0.000", "0.000", "-0.240", "-0.050"] },
      { srNo: "7.4", item: "Bin repairing in-house", inv: "0", totalPlan: "0.060", plan: Array(12).fill("0.005"), actual: ["0.000", "0.005", "", "0.002", "0.002", "0.002", "0.002", "0.002", "0.000", "0.003"] },
      { srNo: "7.5", item: "Reduce wraping polybags consumption by usages of belt", inv: "0", totalPlan: "0.072", plan: Array(12).fill("0.006"), actual: ["0.000", "0.122", "", "0.114", "0.114", "0.228", "0.114", "0.114", "0.114", "0.114"] },
      { srNo: "7.6", item: "Saving from capex items", inv: "0", totalPlan: "", isGreenBg: true, plan: ["", "", "", "", "", "0.200"], actual: ["", "", "", "", "", "0.000"] },
    ],
    deptMonthly: {
      plan: ["0.141", "0.141", "0.141", "0.141", "0.141", "0.341", "0.141", "0.141", "0.141", "0.141", "0.141", "0.141"],
      actual: ["0.000", "0.637", "0.000", "0.326", "", "0.624", "0.314", "0.224", "0.023", "0.165", "", ""],
    },
    deptCum: {
      plan: ["0.141", "0.282", "0.423", "0.564", "0.705", "1.046", "1.187", "1.328", "1.469", "1.610", "1.751", "1.892"],
      actual: ["0.000", "0.637", "0.637", "0.963", "0.963", "1.587", "1.901", "2.125", "2.147", "2.312", "", ""],
    },
  },
  {
    department: "SRC",
    items: [
      { srNo: "8.1", item: "JB productivity improvement (280 Nos/ Shift to 320 Nos/ Shift)", inv: "0", totalPlan: "", plan: Array(12).fill("0.040"), actual: ["0.000", "0.010", "0.011", "0.017", "0.017", "0.015", "0.022", "0.022", "0.018", "0.019"] },
      { srNo: "8.2", item: "YY8 production - productivity improvement ( 400 Nos to 620 Nos / Shift )", inv: "0", totalPlan: "", plan: ["", "", "0.090", "0.030", "0.030", ...Array(7).fill("0.083")], actual: ["0.151", "0.148", "0.172", "0.067", "0.062", "0.083", "0.061", "0.020", "0.170", "0.126"] },
      { srNo: "8.3", item: "In-direct manpower reduction by installing new line", inv: "0", totalPlan: "", plan: ["", ...Array(11).fill("0.018")], actual: ["", "0.000", "0.000", "0.000", "0.000", "0.000", "0.018", "0.018", "0.018", "0.018"] },
      { srNo: "8.4", item: "Line -5 manpower reduction in respect to budget by merging to station at design stage", inv: "0", totalPlan: "", plan: ["", ...Array(11).fill("0.018")], actual: ["", "0.000", "0.000", "0.000", "0.000", "0.000", "0.018", "0.018", "0.018", "0.018"] },
      { srNo: "8.5", item: "YY8 bending jig for sample inspection - Scrap reduction", inv: "0", totalPlan: "", plan: ["", "", "", "", ...Array(8).fill("0.030")], actual: ["", "", "", "", "0", "0", "0", "0", "0.01", "0.00905"] },
      { srNo: "8.6", item: "Terminal scrap reduction by change sample prepration method", inv: "", totalPlan: "", plan: ["", ...Array(11).fill("0.020")], actual: ["", "", "", "", "", "0.020", "0.022", "0.022", "0.019", "0.023"] },
      { srNo: "8.7", item: "Dummy scrap cost reduction", inv: "", totalPlan: "", plan: ["", "0.026", ...Array(10).fill("0.013")], actual: ["", "0.026", "0.014", "0.014", "0.014", "0.014", "0.014", "0.014", "0.012", "0.014"] },
      { srNo: "8.8", item: "CPA dedect sensor consumption control", inv: "", totalPlan: "", plan: ["", ...Array(11).fill("0.05")], actual: ["", "0.050", "0.015", "0.049", "0.049", "0.049", "0.049", "0.049", "0.049", "0.049"] },
      { srNo: "8.9", item: "Mold cover drop scrap cost reduction", inv: "", totalPlan: "", plan: ["", ...Array(11).fill("0.033")], actual: ["", ...Array(9).fill("0.033")] },
      { srNo: "8.10", item: "SCS slide cutter consumption reduction", inv: "", totalPlan: "", plan: ["", "0.024", ...Array(10).fill("0.012")], actual: ["", "0.024", "0.026", "0.011", "0.019", "0.016", "0.019", "0.019", "0.014", "0.019"] },
    ],
    deptMonthly: {
      plan: ["0.040", "0.229", "0.284", "0.234", "0.264", "0.317", "0.317", "0.317", "0.317", "0.317", "0.317", "0.317"],
      actual: ["0.151", "0.301", "0.271", "0.192", "0.101", "0.239", "0.256", "0.215", "0.361", "0.329", "", ""],
    },
    deptCum: {
      plan: ["0.040", "0.269", "0.552", "0.786", "1.049", "1.366", "1.683", "1.999", "2.316", "2.632", "2.949", "3.266"],
      actual: ["0.151", "0.452", "0.723", "0.914", "1.015", "1.254", "1.510", "1.724", "2.085", "2.414", "", ""],
    },
  },
  {
    department: "PE",
    items: [
      { srNo: "9.1", item: "CCIS-2 Label merging with Store initiated label", inv: "0.001", totalPlan: "", plan: ["", "", "", "0.080"], actual: ["", "", "", "0"] },
      { srNo: "9.2", item: "Manpower saving at C&C due to label merging", inv: "0", totalPlan: "", plan: ["", "", ...Array(10).fill("0.017")], actual: ["", "", "", ...Array(7).fill("0.000")] },
      { srNo: "9.3", item: "Label saving at C&C due to label merging (Wire label, Terminal Label & Seal Label)", inv: "0", totalPlan: "", plan: ["", "", ...Array(9).fill("0.015")], actual: ["", "", "", "0.000", "0.010", "0.000", "0.000", "0.000", "0.000", "0.000"] },
      { srNo: "9.4", item: "Sales of not in use material", inv: "0", totalPlan: "", plan: ["", "", "", "", "", "", "", "0.020"], actual: ["", "", "0.028"] },
      { srNo: "9.5", item: "Repair & Maintenance : Tooling Budget reduction (2%)", inv: "0", totalPlan: "0.250", plan: ["", "", ...Array(10).fill("0.025")], actual: ["", "", "0.057", "", "0.000", "0.025", "0.025", "0.025", "0.028", "0.028"] },
      { srNo: "9.6", item: "Capex : Process development cost reduction & optimization in new project (YED MC26, Y2V, YWD & YHB MC26)", inv: "0.65", totalPlan: "1.000", plan: ["", "", "", "", "", "", "", "", "", "", "", "1.0"], actual: ["", "", "0.040", "", "", "", "", "", "", "3.200"] },
      { srNo: "9.7", item: "4 Manpower to be save - By LCA", inv: "0.7", totalPlan: "0.476", plan: ["", "", "", "", "", ...Array(7).fill("0.068")], actual: ["", "", "", "", "", ...Array(5).fill("0.000")] },
      { srNo: "9.8", item: "Capex saving in plant expension", inv: "0", totalPlan: "", isGreenBg: true, plan: ["", "", "", "", "", "", "", "", "", "1.000"], actual: [] },
      { srNo: "9.9", item: "Process optimization - Rolling & Twist wrap station optimization", inv: "0", totalPlan: "", plan: [], actual: ["", "", "", "0.119", "0.085", "0.085", "0.085", "0.085", "0.085", "0.085"] },
    ],
    deptMonthly: {
      plan: ["0.000", "0.000", "0.057", "0.137", "0.057", "0.125", "0.125", "0.145", "0.125", "1.125", "0.125", "1.110"],
      actual: ["", "", "0.125", "0.119", "0.095", "0.110", "0.110", "0.110", "0.113", "3.313", "", ""],
    },
    deptCum: {
      plan: ["0.000", "0.000", "0.057", "0.195", "0.252", "0.377", "0.503", "0.648", "0.773", "1.898", "2.024", "3.134"],
      actual: ["0.000", "0.000", "0.125", "0.244", "0.339", "0.449", "0.559", "0.669", "0.782", "4.095", "", ""],
    },
  },
  {
    department: "Safety",
    items: [
      { srNo: "10.1", item: "Reduce anticut handgloves cost & Goggles", inv: "0", totalPlan: "", plan: Array(12).fill("0.002"), actual: ["0.001", "0.001", "0.001", "0.001", "0.001", "0.011", "0.011", "0.000", "0.004", "0.000"] },
      { srNo: "10.2", item: "Fire extinguisher refilling cost reduction", inv: "0", totalPlan: "", plan: ["", "", "", "", ...Array(8).fill("0.001")], actual: ["", "", "", "", ...Array(6).fill("0.000")] },
      { srNo: "10.3", item: "EPR consultation cost reduction", inv: "0", totalPlan: "", plan: ["", "", "", "", "", "", "", "", "", "0.005"], actual: ["", "", "", "", "", "", "", "", "", "0.000"] },
      { srNo: "10.4", item: "Thermography cost reduction by Negotiation", inv: "0", totalPlan: "", plan: ["", "", "", "", "", "", "", "", "", "0.005"], actual: ["0.019", "", "", "", "", "", "", "", "", "0.000"] },
      { srNo: "10.5", item: "Price Negotiation and finilization of Gift items", inv: "0", totalPlan: "", plan: [...Array(11).fill("0.005"), "0.006"], actual: ["", "", "0.005", "0.005", "0.005", "0.005", "0.005", "0.000", "0.000", "0.000"] },
    ],
    deptMonthly: {
      plan: ["0.008", "0.008", "0.008", "0.008", "0.009", "0.009", "0.009", "0.009", "0.009", "0.019", "0.009", "0.009"],
      actual: ["0.020", "0.001", "0.006", "0.006", "0.006", "0.016", "0.016", "0.000", "0.004", "0.000", "", ""],
    },
    deptCum: {
      plan: ["0.008", "0.015", "0.023", "0.030", "0.039", "0.048", "0.056", "0.065", "0.073", "0.092", "0.101", "0.110"],
      actual: ["0.020", "0.021", "0.027", "0.033", "0.039", "0.055", "0.071", "0.071", "0.075", "0.075", "", ""],
    },
  },
  {
    department: "Finance",
    items: [
      { srNo: "11.1", item: "FD interest saving", inv: "0", totalPlan: "", plan: ["0.125"], actual: ["0.125"] },
      { srNo: "11.2", item: "GST Annual Compliances FY 25-26 (Dec- 0.05 MINR)", inv: "0", totalPlan: "", plan: ["", "", "", "", "", "", "", "", "", "", "", "0.050"], actual: [] },
      { srNo: "11.3", item: "Interest cost saving (Aug to Dec- 0.05 MINR)", inv: "0", totalPlan: "", plan: ["", "", "", "", "", "", "", "", "", "", "", "0.050"], actual: [] },
    ],
    deptMonthly: {
      plan: ["0.125", "", "", "", "", "", "", "", "", "", "", "0.100"],
      actual: ["0.125"],
    },
    deptCum: {
      plan: [...Array(11).fill("0.125"), "0.225"],
      actual: Array(10).fill("0.125"),
    },
  },
  {
    department: "IT",
    items: [
      { srNo: "12.1", item: "Tonner refilling - By increase 3rd time refilling", inv: "0", totalPlan: "", plan: ["", "", ...Array(10).fill("0.002")], actual: ["", "0.004", "", "0.004", "0.002", "0.002", "0.002", "0.002", "0.002", "0.002"] },
      { srNo: "12.2", item: "DOJO process improvement (Paper Saving)", inv: "0", totalPlan: "", plan: ["", "", "", "", ...Array(8).fill("0.013")], actual: ["", "", "", "", "0.000", "0.000", "0.000", "0.002", "0.002", "0.002"] },
      { srNo: "12.3", item: "Company JIO +Airtel SIM Card review", inv: "0", totalPlan: "", plan: Array(12).fill("0.003"), actual: ["", "0.018", "0.014", "0.010", "0.005", "0.004", "0.004", "0.003", "0.004", "0.003"] },
      { srNo: "12.4", item: "System procurement (Desktop/AIO)", inv: "0", totalPlan: "", plan: ["", "", "", "", "", "", "", "0.19"], actual: ["", "", "", "", "", "", "", "0.000", "", "0.040"] },
      { srNo: "12.5", item: "IT repairing and Maintenance", inv: "0", totalPlan: "", plan: Array(12).fill("0.003"), actual: ["", "0.006", "0.012", "0.003", "0.005", "0.003", "0.003", "0.020", "0.003", "0.000"] },
      { srNo: "12.6", item: "Dojo Phase - II", inv: "0", totalPlan: "", plan: ["", "", "", "", "", "", "", "", "", "0.100"], actual: ["", "", "", "", "", "", "", "", "", "0.200"] },
      { srNo: "12.7", item: "Design software license renewal", inv: "0", totalPlan: "0.1", plan: ["", "", "", "", "", "", "0.030"], actual: ["", "", "0.020"] },
      { srNo: "12.8", item: "Website maintenance charges", inv: "0", totalPlan: "0.1", plan: ["", "", "", "", "", "0.025", "", "", "", "0.300"], actual: ["", "", "", "", "", "", "", "0.025", "", "0.000"] },
      { srNo: "12.9", item: "Capex saving (New Projects)", inv: "0", totalPlan: "0.1", plan: ["", "", "", "", "", "", "", "", "", "0.300", "0.100"], actual: ["", "", "", "", "", "", "", "", "", "0.750"] },
    ],
    deptMonthly: {
      plan: ["0.006", "0.006", "0.008", "0.008", "0.021", "0.046", "0.051", "0.211", "0.021", "0.721", "0.121", "0.021"],
      actual: ["", "0.028", "0.026", "0.017", "0.012", "0.009", "0.009", "0.050", "0.009", "0.997", "", ""],
    },
    deptCum: {
      plan: ["0.006", "0.012", "0.020", "0.028", "0.049", "0.094", "0.145", "0.355", "0.376", "1.096", "1.217", "1.237"],
      actual: ["0.000", "0.028", "0.054", "0.071", "0.083", "0.092", "0.101", "0.151", "0.160", "1.157", "", ""],
    },
  },
  {
    department: "CFT",
    items: [
      { srNo: "13.1", item: "RM saving in Speaker harness through (Import to Local)", inv: "0", totalPlan: "1.242", plan: Array(12).fill("0.104"), actual: ["0.091", "0.025", "0.062", "0.025", "0.035", "0.078", "0.053", "0.051", "0.085", "0.077"] },
      { srNo: "13.2", item: "YL7 Components used from Dead Stock (RM Procurements savings)", inv: "0", totalPlan: "0.48", plan: Array(12).fill("0.040"), actual: ["0.011", "0.007", "0.018", "0.035", "0.033", "0.029", "0.042", "0.043", "0.035", "0.041"] },
      { srNo: "13.3", item: "Other spare part through savings- procurements ( Import to Local )", inv: "0", totalPlan: "0.12", plan: Array(12).fill("0.010"), actual: ["0.000", "0.000", "0.005", "0.000", "0.000", "0.000", "0.000", "0.000", "0.000", "0.000"] },
      { srNo: "13.4", item: "New CBN roll development", inv: "0", totalPlan: "", plan: [], actual: ["", "", "", "", "", "", "", "", "", "", "0.020"] },
      { srNo: "13.5", item: "Packing standards revised for FG bins", inv: "0", totalPlan: "", plan: [], actual: ["", "", "", "", "", "", "", "0.063", "0.009", "0.008"] },
    ],
    deptMonthly: {
      plan: Array(12).fill("0.154"),
      actual: ["0.102", "0.032", "0.085", "0.068", "0.068", "0.107", "0.095", "0.157", "0.129", "0.126", "", ""],
    },
    deptCum: {
      plan: ["0.154", "0.307", "0.461", "0.614", "0.768", "0.921", "1.075", "1.228", "1.382", "1.535", "1.689", "1.842"],
      actual: ["0.102", "0.134", "0.219", "0.287", "0.354", "0.461", "0.556", "0.714", "0.842", "0.968", "", ""],
    },
  },
  {
    department: "D&D",
    items: [
      { srNo: "14.1", item: "Reduction of wire consumption by wire tunning (YED)", inv: "0", totalPlan: "", plan: ["", ...Array(11).fill("0.103")], actual: ["", "", "0.049", "0.113", "0.113", "0.108", "0.108", "0.114", "0.130", "0.141"] },
      { srNo: "14.2", item: "Reduction of wire consumption by wire tunning (YHB)", inv: "0", totalPlan: "", plan: ["", ...Array(11).fill("0.014")], actual: ["", "", "0", "0", "0.010", "0.011", "0.011", "0.014", "0.011", "0.012"] },
      { srNo: "14.3", item: "Reduction of wire consumption by wire tunning (YHC)", inv: "0", totalPlan: "", plan: [], actual: ["", "", "0", "0", "0.008", "0.016", "0.016", "0.017", "0.017", "0.023", "0.017", "0.017"] },
    ],
    deptMonthly: {
      plan: ["", ...Array(11).fill("0.117")],
      actual: ["", "0.000", "0.049", "0.113", "0.123", "0.135", "0.135", "0.145", "0.158", "0.176", "", ""],
    },
    deptCum: {
      plan: ["", "0.117", "0.234", "0.351", "0.468", "0.585", "0.702", "0.819", "0.936", "1.053", "1.170", "1.287"],
      actual: ["", "0.000", "0.049", "0.162", "0.285", "0.420", "0.555", "0.700", "0.858", "1.034", "", ""],
    },
  },
];

export const GRAND_TOTAL_2026 = {
  inv: "2.929",
  plan: ["0.945", "1.642", "1.753", "1.873", "1.725", "2.262", "2.068", "2.363", "2.073", "3.746", "2.311", "3.148"],
  actual: ["0.946", "1.770", "1.801", "1.958", "1.678", "2.655", "2.134", "2.181", "2.207", "6.405", "", ""],
};

export const COST_SAVING_2024_SECTIONS = [
  {
    department: "HR",
    items: [
      { srNo: "1.1", item: "Paper saving -(By modification in Answer sheet)", inv: "0", totalPlan: "", plan: Array(12).fill("0.0058"), actual: ["0.0000", "0.0000", "0", "0", "0", "0", "0", "0", "0", "0"] },
      { srNo: "1.3", item: "Reduction of uniform cost (Shirt)", inv: "0", totalPlan: "", plan: [], actual: [] },
      { srNo: "1.4", item: "Reduction of uniform cost (Jacket)", inv: "0", totalPlan: "", plan: [], actual: [] },
      { srNo: "1.6", item: "Saving through increase of D.Voc manpower more then Budget of 47 Nos", inv: "", totalPlan: "", plan: [], actual: [] },
      { srNo: "1.7", item: "Saving through increase of apprentices manpower more then budget of 50 Nos", inv: "", totalPlan: "", plan: [], actual: [] },
    ],
    deptMonthly: {
      plan: Array(12).fill("0.0058"),
      actual: ["0.0000", "", "0.0000", "0.0000", "0.0000", "0.0000", "-", "-", "-", "-", "", ""],
    },
    deptCum: {
      plan: ["0.0058", "0.0116", "0.0174", "0.0232", "0.029", "0.0348", "0.0406", "0.0464", "0.0522", "0.058", "0.0638", "0.0696"],
      actual: ["0.0000", "0.0000", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00"],
    },
  },
  {
    department: "Maintenance",
    items: [
      { srNo: "2.1", item: "Reduction in LED lights procurement by repairing it", inv: "0", totalPlan: "", plan: ["0.005", "0.0050", "0.0040", "0.0050", "0.0050", "0.0045", "0.0045", "0.0045", "0.0045", "0.0045", "0.0045", "0.0045"], actual: [] },
      { srNo: "2.2", item: "Maintenance Cost reduction by Comprehensive AMC of DG 3", inv: "0", totalPlan: "", plan: ["0.003", "0.003", ...Array(10).fill("0.00266")], actual: [] },
      { srNo: "2.4", item: "Spare localization - Proximity Sensor, Cylinder etc.. (Phase...)", inv: "0", totalPlan: "", plan: ["", "", "0.0149", ...Array(9).fill("0.00496")], actual: Array(10).fill("0.016") },
      { srNo: "2.7", item: "Replace metallic wire guide by ceramic wire guide in C&C - TRD 411F machine", inv: "0", totalPlan: "", plan: ["", "", "", "", "", ...Array(7).fill("0.0095")], actual: ["", "", "", "", "", ...Array(5).fill("0.010")] },
      { srNo: "2.8", item: "AMC cost reduction against budget", inv: "0", totalPlan: "", plan: ["", "", ...Array(10).fill("0.009")], actual: ["", "", ...Array(8).fill("0.009")] },
      { srNo: "2.9", item: "Energy saving by replacement of old AC", inv: "0.4", totalPlan: "", plan: ["", "", "", "", "0.006", "0.006", "0.006", "0.006", "0.006"], actual: ["", "", "", "", "0.006", "0.006", "0.006", "0.006", "0.006"] },
      { srNo: "2.10", item: "Spare parts cost negotiation", inv: "0", totalPlan: "", plan: ["", "", "", ...Array(9).fill("0.03")], actual: ["", "", "", ...Array(7).fill("0.030")] },
      { srNo: "2.11", item: "Not detector assembly change from metal to Ceramic", inv: "0", totalPlan: "", plan: ["", "", "", "", "", ...Array(7).fill("0.01")], actual: Array(10).fill("0.011") },
      { srNo: "2.12", item: "Energy saving by replacement of 20 W led light with 12 W", inv: "0.27", totalPlan: "", plan: ["", "", "", "", ...Array(8).fill("0.0034")], actual: Array(10).fill("0.008") },
      { srNo: "2.13", item: "Reduce water consumption by utilization of RO rejected water in Toilets", inv: "0.2", totalPlan: "", plan: [], actual: Array(10).fill("0.010") },
      { srNo: "2.14", item: "Energy saving by installation of Motion sensor", inv: "0.012", totalPlan: "", plan: [], actual: Array(10).fill("0.005") },
    ],
    deptMonthly: {
      plan: ["0.0080", "0.0080", "0.0306", "0.0506", "0.0610", "0.0814", "0.0814", "0.0814", "0.0814", "0.0754", "0.0754", "0.0754"],
      actual: ["0.0504", "0.0504", "0.0594", "0.0894", "0.0954", "0.1049", "0.1049", "0.1049", "0.1049", "0.0989", "", ""],
    },
    deptCum: {
      plan: ["0.01", "0.02", "0.05", "0.10", "0.16", "0.24", "0.32", "0.40", "0.48", "0.56", "0.63", "0.71"],
      actual: ["0.05", "0.10", "0.16", "0.25", "0.34", "0.45", "0.55", "0.66", "0.76", "0.86", "0.86", "0.86"],
    },
  },
  {
    department: "C&C",
    items: [
      { srNo: "3.1", item: "Consumbale items saving (Rubber)", inv: "0", totalPlan: "", plan: [], actual: [] },
      { srNo: "3.7", item: "Teaching sample wire length reduction (Before - 150 mm , After- 120 mm)", deptLabel: "C&C - Sandeep", inv: "", totalPlan: "", plan: Array(12).fill("0.011"), actual: Array(10).fill("0.011") },
      { srNo: "3.8", item: "Terminal cup comminization", inv: "", totalPlan: "", plan: Array(12).fill("0.007"), actual: Array(10).fill("0.007") },
    ],
    deptMonthly: {
      plan: Array(12).fill("0.02"),
      actual: [...Array(10).fill("0.02"), "", ""],
    },
    deptCum: {
      plan: ["0.0182", "0.0364", "0.0546", "0.0728", "0.091", "0.1092", "0.1274", "0.1456", "0.1638", "0.182", "0.2002", "0.2184"],
      actual: ["0.0182", "0.0364", "0.0546", "0.0728", "0.091", "0.1092", "0.1274", "0.1456", "0.1638", "0.182", "0.182", "0.182"],
    },
  },
  {
    department: "Assembly",
    items: [
      { srNo: "4.6", item: "Tape saving (Optimization of tapping process)", inv: "0", totalPlan: "", plan: ["", "", "", "0.45", "", "", "", "0.45", "", "", "0.45"], actual: ["", "", "", "0.45"] },
      { srNo: "4.7", item: "Paint marker replace with permanent marker", inv: "", totalPlan: "", plan: ["", "", "", "", "", "", "", "", "0.018"], actual: ["", "", "0.05", "0.02", "0.04", "0.09", "0.03000", "0.18", "0.02", "0.02"] },
    ],
    deptMonthly: {
      plan: ["0", "0", "0", "0.45", "0", "0", "0", "0.45", "0", "0", "0.45", "0"],
      actual: ["0", "0", "0.05", "0.47", "0.04", "0.09", "0.03", "0.18", "0.018", "0.018", "", ""],
    },
    deptCum: {
      plan: ["0", "0", "0", "0.45", "0.45", "0.45", "0.45", "0.9", "0.9", "0.9", "1.35", "1.35"],
      actual: ["0", "0", "0.05212", "0.52104", "0.56504", "0.65327", "0.6833", "0.863272", "0.8813", "0.89927", "", ""],
    },
  },
  {
    department: "QA",
    items: [
      { srNo: "5.1", item: "Reuse of markers", inv: "", totalPlan: "", plan: [], actual: [] },
      { srNo: "5.6", item: "Calibration cost optimization through negosation change ,in-house calibration", inv: "", totalPlan: "", plan: ["", "", "", "", "", "", "", "", "", "", "", "0.009"], actual: [] },
      { srNo: "5.8", item: "Spare & consumable 5% target reduce", inv: "", totalPlan: "", plan: [], actual: [] },
      { srNo: "5.9", item: "Elimanatation of shoe cover for internal staff entrance in lab", inv: "", totalPlan: "", plan: [], actual: [] },
      { srNo: "5.10", item: "SLE microcraft testing machine ,consumable costing reduce", inv: "", totalPlan: "", plan: ["", ...Array(9).fill("0.0043")], actual: Array(10).fill("0.004") },
      { srNo: "5.12", item: "Paper inspection report format combine", inv: "", totalPlan: "", plan: ["", ...Array(6).fill("0.008")], actual: Array(4).fill("0.008") },
      { srNo: "5.13", item: "Stop change quality record maintence hard copy to soft copy", inv: "", totalPlan: "", plan: ["", "", "", "0.05"], actual: ["", "", "", "0.05"] },
      { srNo: "5.14", item: "Data recording book removal", inv: "", totalPlan: "", plan: ["", ...Array(9).fill("0.004")], actual: Array(10).fill("0.004") },
    ],
    deptMonthly: {
      plan: ["0", "0.0163", "0.0163", "0.0663", "0.0163", "0.0163", "0.0163", "0.0083", "0.0083", "0.004", "0", "0.009"],
      actual: ["0.0123", "0.0163", "0.0163", "0.0663", "0.0083", "0.0083", "0.0083", "0.0083", "0.0083", "0.01", "", ""],
    },
    deptCum: {
      plan: ["0", "0.0163", "0.0326", "0.0989", "0.1152", "0.1315", "0.1478", "0.1561", "0.1644", "0.1684", "0.1684", "0.1774"],
      actual: ["0.0123", "0.0286", "0.0449", "0.1112", "0.1195", "0.1278", "0.1361", "0.1444", "0.1527", "0.161", "", ""],
    },
  },
  {
    department: "Store",
    items: [
      { srNo: "6.1", item: "Stop pasting of Kanban sticker while shifting the material from WH-1 to RM-1", inv: "0", totalPlan: "", plan: Array(12).fill("0.005"), actual: Array(10).fill("0.005") },
      { srNo: "6.2", item: "Reuse of corner in FG receved with SRC parts shipment coming from FAS Philippines", inv: "0", totalPlan: "", plan: ["", ...Array(11).fill("0.0025")], actual: Array(10).fill("0.05") },
      { srNo: "6.4", item: "Negotiate with supplier to reduce price on behalf of current purchase price and market comparison", inv: "0", totalPlan: "", plan: [], actual: [] },
      { srNo: "6.5", item: "Scrap comparision and ehenance price", inv: "0", totalPlan: "", plan: ["", "0.05", "0.05", "0.05", ...Array(8).fill("0.075")], actual: ["", "0.05", "0.05", "0.05", "-", "-", "0.0000", "0.0000", "0.0000", "0.0000"] },
      { srNo: "6.6", item: "Identification purchasing of packing items and waste generation in Store (Plan for reuse)", inv: "0", totalPlan: "", plan: ["", ...Array(9).fill("0.08")], actual: ["", "0.08", "0.08", "0.08", "", "", "0.08", "-"] },
    ],
    deptMonthly: {
      plan: ["0.005", "0.1375", "0.1375", "0.1375", "0.1625", "0.1625", "0.1625", "0.1625", "0.1625", "0.0825", "0.0825", "0.0825"],
      actual: ["0.055", "0.185", "0.185", "0.185", "0.055", "0.06", "0.135", "0.055", "0.055", "0.06", "", ""],
    },
    deptCum: {
      plan: ["0.005", "0.1425", "0.28", "0.4175", "0.58", "0.7425", "0.905", "1.0675", "1.23", "1.3125", "1.395", "1.4775"],
      actual: ["0.06", "0.24", "0.43", "0.61", "0.67", "0.72", "0.86", "0.91", "0.97", "1.02", "", ""],
    },
  },
  {
    department: "FG",
    items: [
      { srNo: "7.1", item: "Packaging cost reduction by reuse of boxed (MRLP)", inv: "", totalPlan: "", plan: Array(12).fill("0.02"), actual: ["", "0.02", "0.02", "0.02", "0.02", "0.02", "0.02", "0.02", "0.004", "0.004"] },
      { srNo: "7.4", item: "Transportation cost TBISPY TO SMG", inv: "", totalPlan: "", isRed: true, isGreenBg: true, plan: [], actual: [] },
      { srNo: "7.5", item: "MSIL Transportation cost reduction", inv: "", totalPlan: "", isRed: true, isGreenBg: true, plan: [], actual: ["", "", "", "", "", "", "-", "", "-"] },
      { srNo: "7.7", item: "Truck Space optimization - YED Gujarat", inv: "", totalPlan: "", plan: [], actual: [] },
      { srNo: "7.8", item: "Cost saving in stretch flim - Price reduction", inv: "", totalPlan: "", plan: [], actual: [] },
      { srNo: "7.9", item: "Abro tape price reduction - Supplier change", inv: "", totalPlan: "", plan: [], actual: [] },
      { srNo: "7.10", item: "Cost saving in stretch flim through reduction in consumption by optimised no of wrapping", inv: "", totalPlan: "", plan: [], actual: [] },
    ],
    deptMonthly: {
      plan: Array(12).fill("0.02"),
      actual: ["0.00", "0.02", "0.02", "0.02", "0.02", "0.02", "0.02", "0.02", "0.004", "0.00", "", ""],
    },
    deptCum: {
      plan: ["0.02", "0.04", "0.06", "0.08", "0.1", "0.12", "0.14", "0.16", "0.18", "0.2", "0.22", "0.24"],
      actual: ["0.000", "0.020", "0.040", "0.060", "0.080", "0.100", "0.120", "0.140", "", "0.148", "", ""],
    },
  },
  {
    department: "SRC",
    items: [
      { srNo: "8.1", item: "Reduce of grease wastage (Grease Pump)", inv: "0.65", totalPlan: "", plan: Array(12).fill("0.05"), actual: Array(10).fill("0.05") },
      { srNo: "8.2", item: "QRS Reduce - Line 2,3 & 4 (Except S2R-017)", inv: "", totalPlan: "", plan: ["", ...Array(11).fill("0.04")], actual: Array(10).fill("0.06") },
      { srNo: "8.3", item: "Barcode printer head consumption cost reduction by using bothside", inv: "", totalPlan: "", plan: ["", "", "", "", "", "0.02", "", "0.02", "", "0.02", "", "0.02"], actual: Array(10).fill("0.02") },
      { srNo: "8.5", item: "Safety Shoe Removal", inv: "", totalPlan: "", plan: [], actual: [] },
    ],
    deptMonthly: {
      plan: ["0.05", "0.09", "0.09", "0.09", "0.09", "0.11", "0.09", "0.11", "0.09", "0.11", "0.09", "0.11"],
      actual: ["0.13", "0.130", "0.130", "0.130", "0.130", "0.130", "0.130", "0.130", "0.130", "0.130", "", ""],
    },
    deptCum: {
      plan: ["0.05", "0.14", "0.23", "0.32", "0.41", "0.52", "0.61", "0.72", "0.81", "0.92", "1.01", "1.12"],
      actual: ["0.13", "0.26", "0.39", "0.52", "0.65", "0.78", "0.91", "1.04", "1.17", "1.3", "", ""],
    },
  },
  {
    department: "PE",
    items: [
      { srNo: "9.4", item: "Manpower reduction (1 Nos) (Multiskilling)", inv: "0", totalPlan: "", plan: [], actual: [] },
    ],
    deptMonthly: {
      plan: Array(12).fill("0"),
      actual: ["0", "", "", "0", "0", "0", "0", "0", "0", "0", "", ""],
    },
    deptCum: {
      plan: Array(12).fill("0"),
      actual: Array(10).fill("0"),
    },
  },
  {
    department: "Safety",
    items: [
      { srNo: "10.1", item: "Monthly deduction of safety goggles amount from left employees", inv: "0", totalPlan: "", plan: Array(10).fill("0.006"), actual: ["0.006", "0.006", "0.006", "0.006", "0.006", "0.016", "-", "-"] },
      { srNo: "10.2", item: "In-house repairing of existing fire extinguishers and Hydrant with old scrap material", inv: "0", totalPlan: "", plan: [], actual: [] },
      { srNo: "10.3", item: "Re-use of handgloves by internal washing", inv: "0.02", totalPlan: "", plan: [], actual: [] },
    ],
    deptMonthly: {
      plan: ["0.006", "0.006", "0.006", "0.006", "0.006", "0.006", "0.006", "0.006", "0.006", "0.006", "0", "0"],
      actual: ["0.006", "0.006", "0.006", "0.006", "0.006", "0.016", "0", "0", "0", "0", "", ""],
    },
    deptCum: {
      plan: ["0.006", "0.012", "0.018", "0.024", "0.03", "0.036", "0.042", "0.048", "0.054", "0.06", "0.06", "0.06"],
      actual: ["0.006", "0.012", "0.018", "0.024", "0.03", "0.046", "0.046", "0.046", "0.046", "0.046", "", ""],
    },
  },
  {
    department: "IT",
    items: [
      { srNo: "12.2", item: "Mobile bill staff", inv: "0", totalPlan: "", plan: [], actual: [] },
    ],
    deptMonthly: {
      plan: Array(12).fill("0"),
      actual: Array(10).fill("0"),
    },
    deptCum: {
      plan: Array(12).fill("0"),
      actual: Array(10).fill("0"),
    },
  },
];

export const GRAND_TOTAL_2024 = {
  inv: "",
  plan: ["0.11", "0.30", "0.32", "0.84", "0.38", "0.42", "0.40", "0.86", "0.39", "0.32", "0.74", "0.32"],
  actual: ["0.27", "0.43", "0.49", "0.98", "0.38", "0.44", "0.45", "0.52", "0.34", "0.33", "", ""],
};


export const COST_SAVING_2025_SECTIONS = [
  {
    department: "HR",
    items: [
      { srNo: "1.1", item: "Reduction of service charge and training fee of security- 3 % reduction from budget", inv: "0", totalPlan: "", isPeachBg: true, plan: [], actual: [] },
      { srNo: "1.2", item: "Saving through increase of apprentices manpower more then budget of 30 Nos (Budget-283 Nos to 313 Nos)", inv: "0", totalPlan: "", isPeachBg: true, plan: [], actual: [] },
      { srNo: "1.3", item: "Manpower service charge reduction 5% to 4.75%", inv: "0", totalPlan: "", isPeachBg: true, plan: [], actual: [] },
      { srNo: "1.4", item: "Reduction of monthly charges of Coffe machine INR 2100 to INR 1400 and material cost.", inv: "0", totalPlan: "0.093", plan: ["0.01", "0.01", "0.010", ...Array(9).fill("0.01")], actual: ["0.01", "0.01", "0.01", "0.01", "0.01", "0.01", "", "0.02", "0.01", "0.01"] },
      { srNo: "1.5", item: "Cost saving through old car", inv: "0", totalPlan: "", isPeachBg: true, plan: [], actual: [] },
      { srNo: "1.6", item: "DBT benefit taken from Govt.", inv: "0", totalPlan: "", isPeachBg: true, plan: [], actual: [] },
      { srNo: "1.7", item: "Medical Claim (GHI) Price reduction through Negiotation", inv: "0", totalPlan: "", isPeachBg: true, plan: [], actual: [] },
    ],
    deptMonthly: {
      plan: ["0.009", "0.010", "0.010", ...Array(9).fill("0.007")],
      actual: ["0.010", "0.010", "0.010", "0.010", "0.010", "0.010", "", "0.020", "0.010", "0.010", "", ""],
    },
    deptCum: {
      plan: ["0.009", "0.019", "0.029", "0.036", "0.043", "0.050", "0.057", "0.064", "0.071", "0.078", "0.086", "0.093"],
      actual: ["0.010", "0.020", "0.030", "0.040", "0.050", "0.060", "0.060", "0.080", "0.090", "0.100", "0.100", "0.100"],
    },
  },
  {
    department: "Maintenance & Utility",
    items: [
      { srNo: "2.1", item: "Spare Cost negotiation- Utility", inv: "0", totalPlan: "0.000", isPeachBg: true, plan: [], actual: [] },
      { srNo: "2.2", item: "AMC Cost reduction", inv: "0", totalPlan: "0.000", isPeachBg: true, plan: [], actual: [] },
      { srNo: "2.3", item: "Air Compressor replacement (1Nos.)", inv: "1.53", totalPlan: "0.141", plan: Array(8).fill("0.018"), actual: ["0.000", "0.000", "0.000", "0.000", "0.000", "0.000", "0.000", "0.000"] },
      { srNo: "2.4", item: "LED Tube light Wattage Reduction (200Nos.)", inv: "", totalPlan: "0.000", plan: [], actual: [] },
      { srNo: "2.5", item: "Old Split AC replacement (10Nos.)", inv: "0.85", totalPlan: "0.059", plan: ["", "", "", ...Array(7).fill("0.010")], actual: ["", "0.000", "0.000", "0.000", "0.000", "0.000", "0.000", "0.010", "0.010", "0.010"] },
      { srNo: "2.6", item: "Air washer replacement (3Nos.)", inv: "1.18", totalPlan: "0.042", plan: ["", "", "", ...Array(9).fill("0.005")], actual: ["", "0.000", "0.000", "0.000", ...Array(6).fill("0.005")] },
      { srNo: "2.7", item: "Street light conversion for Power to Solar (14Nos.)", inv: "", totalPlan: "0.000", isRedBg: true, plan: [], actual: [] },
      { srNo: "2.8", item: "Spare Cost negotiation- Maintenance", inv: "0", totalPlan: "0.000", isPeachBg: true, plan: [], actual: [] },
      { srNo: "2.9", item: "Spare localization - Maintenance", inv: "0", totalPlan: "0.240", plan: Array(12).fill("0.020"), actual: Array(10).fill("0.020") },
      { srNo: "2.10", item: "JT machine Solenoid modification (5nos machine)", inv: "0.0109", totalPlan: "0.060", plan: ["", "", "", "0.060", ...Array(8).fill("0.000")], actual: ["", "0.000", "0.000"] },
      { srNo: "2.11", item: "Twisting Machine Toggle clamp Modification (6nos)", inv: "0.054", totalPlan: "0.070", plan: ["", "", "0.070", ...Array(9).fill("0.000")], actual: ["", "0.000", "0.000"] },
      { srNo: "2.12", item: "TRD301 Machine Strip miss sensor modified (6nos)", inv: "0.0865", totalPlan: "0.060", plan: ["", "", "0.030", "", "", "0.030", ...Array(6).fill("0.000")], actual: ["", "0.000", "0.030", "0.000", "0.000", "0.000", "0.000", "0.030", "0.030", "0.030", "0.030"] },
      { srNo: "2.13", item: "Spare Cost negotiation- Admin", deptLabel: "Admin", inv: "0", totalPlan: "0.000", isPeachBg: true, plan: [], actual: [] },
      { srNo: "2.14", item: "Saving from capex items", inv: "0", totalPlan: "0.000", isPeachBg: true, plan: [], actual: [] },
    ],
    deptMonthly: {
      plan: ["0.038", "0.068", "0.108", "0.112", "0.082", "0.052", "0.052", "0.052", "0.052", "0.042", "0.042", "0.042"],
      actual: ["0.020", "0.050", "0.020", "0.025", "0.025", "0.025", "0.065", "0.065", "0.065", "0.055", "", ""],
    },
    deptCum: {
      plan: ["0.038", "0.105", "0.213", "0.325", "0.407", "0.460", "0.512", "0.564", "0.616", "0.659", "0.701", "0.743"],
      actual: ["0.020", "0.070", "0.090", "0.115", "0.140", "0.165", "0.230", "0.295", "0.360", "0.415", "0.415", "0.415"],
    },
  },
  {
    department: "C&C",
    items: [
      { srNo: "3.1", item: "High Running Wires Covert into Wire Spool (End wire scrap, Material handler manpower - 08 Nos saving, Auto manpower saving by increasing JPH)", inv: "1", totalPlan: "0.000", isPeachBg: true, plan: [], actual: [] },
      { srNo: "3.2", item: "Point Taping Through Machine Instead of Hand (Additional projects to be add - 21.04.25)", inv: "0.75", totalPlan: "0.000", isPeachBg: true, plan: [], actual: [] },
      { srNo: "3.3", item: "2 & 3 MM Wire Scrap Reduction through reuse - Scrap reduction through spool implementation", inv: "0", totalPlan: "0.000", isRedBg: true, plan: [], actual: [] },
      { srNo: "3.4", item: "Space saving (25 Sq Mtr)", inv: "0", totalPlan: "0.076", plan: Array(12).fill("0.006"), actual: Array(10).fill("0.006") },
      { srNo: "3.5", item: "Seal crimping to be shifted in auto from manual to save 1 manpower - Mar'25", inv: "0", totalPlan: "0.000", isPeachBg: true, plan: [], actual: [] },
      { srNo: "3.6", item: "Set-up sample scrap to br dispose in house (3kg/day) - Feb'25", inv: "0", totalPlan: "0.408", plan: Array(12).fill("0.034"), actual: ["0.000", "0.000", "0.000", "0.000", "0.000", "0.000", "0.034", "0.034", "0.034", "0.034"] },
      { srNo: "3.7", item: "Localization of finger cap - Jun'25 (0.15 MINR)", inv: "0", totalPlan: "", isPeachBg: true, plan: [], actual: [] },
      { srNo: "3.8", item: "Rubber bend design to be changed and duribility to be increase", inv: "0", totalPlan: "0.35", isPeachBg: true, plan: [], actual: [] },
    ],
    deptMonthly: {
      plan: Array(12).fill("0.040"),
      actual: ["0.006", "0.006", "0.006", "0.006", "0.006", "0.006", "0.040", "0.040", "0.040", "0.040", "", ""],
    },
    deptCum: {
      plan: ["0.040", "0.081", "0.121", "0.161", "0.202", "0.242", "0.282", "0.322", "0.363", "0.403", "0.443", "0.484"],
      actual: ["0.006", "0.013", "0.019", "0.025", "0.032", "0.038", "0.078", "0.118", "0.159", "0.199", "0.199", "0.199"],
    },
  },
  {
    department: "Assy",
    items: [
      { srNo: "4.1", item: "In- Direct manpower optimization Charging Person (10 Manpower) From 38 to 28 Nos", inv: "0", totalPlan: "0.000", isPeachBg: true, plan: [], actual: [] },
      { srNo: "4.2", item: "In- Direct manpower optimization -SAP Person (1 Manpower) From 2 to 1 Nos", inv: "0", totalPlan: "0.000", isPeachBg: true, plan: [], actual: [] },
      { srNo: "4.3", item: "Usages of Component from YL7 dead stock", inv: "0.015", totalPlan: "0.000", isPeachBg: true, plan: [], actual: [] },
      { srNo: "4.4", item: "Two manpower reduction - Kanban folder process - Drop, Not feasible except single wire", inv: "", totalPlan: "0.000", isRedBg: true, plan: [], actual: [] },
      { srNo: "4.5", item: "Reduce 1 direct manpower at Floor YHB-3 by merging s/a hangers", inv: "0.01", totalPlan: "0.000", isPeachBg: true, plan: [], actual: [] },
      { srNo: "4.6", item: "Space saving (65 Sq Mtr)", inv: "0", totalPlan: "0.180", plan: Array(12).fill("0.015"), actual: Array(10).fill("0.015") },
      { srNo: "4.7", item: "Paper saving (Eliminate formats - FTM-WH-QA-102)", inv: "0", totalPlan: "0.000", plan: [], actual: Array(10).fill("0.000") },
      { srNo: "4.8", item: "Eliminate safety goggle from sub assembly hander by adding PVC curtatin", inv: "0.01", totalPlan: "0.000", plan: [], actual: Array(10).fill("0.009") },
      { srNo: "4.9", item: "Scrap saving in dead stock by dismantling of harness", inv: "0.015", totalPlan: "0.000", isPeachBg: true, plan: [], actual: [] },
      { srNo: "4.10", item: "Manpower optimization at Floor YHB line by shifting taping portion to air bag area (4 Taping Manpower save) - Start -Jul'25 - 0.384 MINR", inv: "", totalPlan: "0.000", isPeachBg: true, plan: [], actual: [] },
      { srNo: "4.11", item: "YED wire tunning feasibility study to be shared by -21.11.2025", inv: "", totalPlan: "", plan: [], actual: [] },
    ],
    deptMonthly: {
      plan: Array(12).fill("0.015"),
      actual: Array(10).fill("0.024"),
    },
    deptCum: {
      plan: ["0.015", "0.030", "0.045", "0.060", "0.075", "0.090", "0.105", "0.120", "0.135", "0.150", "0.165", "0.180"],
      actual: ["0.024", "0.047", "0.071", "0.094", "0.118", "0.141", "0.165", "0.188", "0.212", "0.235", "", ""],
    },
  },
  {
    department: "QA",
    items: [
      { srNo: "5.1", item: "In- Direct manpower optimization -YHB-Bumper (1 Manpower)", inv: "0", totalPlan: "0.000", isPeachBg: true, plan: [], actual: [] },
      { srNo: "5.2", item: "In- Direct manpower optimization -YHB Back Door (1 Manpower)", inv: "0", totalPlan: "0.000", isPeachBg: true, plan: [], actual: [] },
      { srNo: "5.3", item: "Reduce Air Consumption to remove air gun from Sub assembly & ECT station", inv: "0", totalPlan: "0.000", plan: [], actual: ["0.000", "0.000", "0.000"] },
      { srNo: "5.4", item: "Red folder removal from inspection station", inv: "0", totalPlan: "0.036", plan: Array(12).fill("0.003"), actual: Array(10).fill("0.003") },
      { srNo: "5.5", item: "A4 paper Consumption reduce through format combine & other ideas.", inv: "0", totalPlan: "0.144", plan: Array(12).fill("0.012"), actual: Array(10).fill("0.012") },
      { srNo: "5.6", item: "A4 Paper Consumption reduction by modifying master sample format", inv: "0", totalPlan: "0.006", plan: Array(12).fill("0.001"), actual: Array(10).fill("0.001") },
      { srNo: "5.7", item: "Consumable Cost reduction of 5% reduction", inv: "0", totalPlan: "0.019", plan: ["", "", "", "", "", "", ...Array(6).fill("0.003")], actual: [] },
      { srNo: "5.8", item: "Calibration Cost reduction 5% (Through in-house Calibration)", inv: "0", totalPlan: "0.008", plan: ["", ...Array(8).fill("0.001")], actual: Array(10).fill("0.001") },
      { srNo: "5.9", item: "Reduction of Folder & Rubber bend by introducing Kanban attaching method change - Drop due to not feasible", inv: "", totalPlan: "0.000", isRedBg: true, plan: [], actual: [] },
      { srNo: "5.10", item: "Scrap old C&C Quality record", inv: "0", totalPlan: "0.000", isPeachBg: true, plan: [], actual: [] },
      { srNo: "5.11", item: "03 Manpower reduced from QC R/W", inv: "0", totalPlan: "0.000", isPeachBg: true, plan: [], actual: [] },
      { srNo: "5.12", item: "03 Manpower reduction at Heat Shrinkage", inv: "0", totalPlan: "0.000", isPeachBg: true, plan: [], actual: [] },
      { srNo: "5.13", item: "A4 Paper Saving by changing the sample keeping method", inv: "0", totalPlan: "0.002", plan: ["", ...Array(11).fill("0.0002")], actual: Array(10).fill("0.0002") },
      { srNo: "5.14", item: "Cost Saving to remove air gun from assembly area", inv: "0.0023", totalPlan: "0.000", isYellowBg: true, plan: [], actual: Array(10).fill("0.0029") },
      { srNo: "5.15", item: "Spare consumption optimozation against budget", inv: "", totalPlan: "", isPeachBg: true, plan: [], actual: [] },
      { srNo: "5.16", item: "Replace paint marker with Blue ink marker", inv: "", totalPlan: "", isPeachBg: true, plan: [], actual: [] },
    ],
    deptMonthly: {
      plan: ["0.016", ...Array(8).fill("0.017"), "0.016", "0.016", "0.016"],
      actual: Array(10).fill("0.020"),
    },
    deptCum: {
      plan: ["0.016", "0.032", "0.049", "0.066", "0.083", "0.099", "0.116", "0.133", "0.149", "0.165", "0.181", "0.196"],
      actual: ["0.020", "0.039", "0.059", "0.079", "0.098", "0.118", "0.137", "0.157", "0.177", "0.196", "", ""],
    },
  },
  {
    department: "Store",
    items: [
      { srNo: "6.1", item: "A4 paper of kitting and Kanban slip", inv: "0", totalPlan: "0.047", plan: ["0.003", ...Array(11).fill("0.004")], actual: Array(10).fill("0.004") },
      { srNo: "6.2", item: "Negotiate with scrap vendor for regular scrap price comparison on behalf or market price", inv: "0", totalPlan: "0.580", plan: ["0.030", ...Array(11).fill("0.050")], actual: ["0.036", "0.040", "0.040", "0.040", "0.040", "0.040", "0.000", "0.000", "0.000", "0.000"] },
      { srNo: "6.3", item: "Implementation of RF Scanner for Kanban Material issuance Paperless transaction 3500 slip per month - 7 RIM * 225 per month", inv: "0", totalPlan: "0.000", isPeachBg: true, plan: [], actual: [] },
      { srNo: "6.4", item: "Manpower reduction - Wire weight and warehouse material location", inv: "0", totalPlan: "0.000", isPeachBg: true, plan: [], actual: [] },
      { srNo: "6.5", item: "Negotiate with stationary and consumable items", inv: "0", totalPlan: "0.055", plan: ["0.000", ...Array(11).fill("0.005")], actual: [...Array(7).fill("0.022"), "0.000", "0.000", "0.000"] },
      { srNo: "6.6", item: "Manpower reduction by shifting 20 kitting parts to Kanban", inv: "0", totalPlan: "0.000", isPeachBg: true, plan: [], actual: [] },
      { srNo: "6.7", item: "Manpower reduction by implementing one part in on pallet from Finolex & FAS pallets", inv: "0", totalPlan: "0.000", isPeachBg: true, plan: [], actual: [] },
      { srNo: "6.8", item: "Empty pallet of Raw Material to be return from Minda Corporation and KFI", inv: "0", totalPlan: "0.074", plan: Array(12).fill("0.006"), actual: Array(10).fill("0.000") },
    ],
    deptMonthly: {
      plan: ["0.039", ...Array(11).fill("0.065")],
      actual: ["0.062", "0.066", "0.066", "0.066", "0.066", "0.066", "0.026", "0.004", "0.004", "0.004", "", ""],
    },
    deptCum: {
      plan: ["0.039", "0.104", "0.170", "0.235", "0.300", "0.365", "0.430", "0.496", "0.561", "0.626", "0.691", "0.756"],
      actual: ["0.062", "0.128", "0.194", "0.260", "0.326", "0.392", "0.418", "0.422", "0.426", "0.430", "", ""],
    },
  },
  {
    department: "FG",
    items: [
      { srNo: "7.1", item: "Cost reduction of FIFO STICKER AND MSIL CARD", inv: "0", totalPlan: "0.000", isPeachBg: true, plan: [], actual: [] },
      { srNo: "7.2", item: "Cost reduction PVC Roll 30 KG through Negotiation Thickness 0.3MM", inv: "0", totalPlan: "0.000", isPeachBg: true, plan: [], actual: [] },
      { srNo: "7.3", item: "Transportation cost TBISPV TO SMG", inv: "0", totalPlan: "0.000", isPeachBg: true, plan: [], actual: [] },
      { srNo: "7.4", item: "TTIBL Sq Meter cost reduction", inv: "0", totalPlan: "0.041", plan: Array(12).fill("0.003"), actual: Array(10).fill("0.002") },
      { srNo: "7.5", item: "Cost saving in stretch film - Price Negotiation", inv: "0", totalPlan: "0.000", isPeachBg: true, plan: [], actual: [] },
      { srNo: "7.6", item: "Bin repairing in-house", inv: "0", totalPlan: "0.648", plan: Array(12).fill("0.054"), actual: Array(10).fill("0.054") },
      { srNo: "7.7", item: "Using of existing bins for new models / damage", inv: "0", totalPlan: "0.600", plan: ["", "", "", "", "", "0.600"], actual: [] },
      { srNo: "7.8", item: "Transportation cost reduction in TRMN supply", inv: "0", totalPlan: "0.000", isPeachBg: true, plan: [], actual: [] },
      { srNo: "7.9", item: "Transportation cost reduction from fme to gujrat warehouse", inv: "0", totalPlan: "0.000", isPeachBg: true, plan: [], actual: [] },
      { srNo: "7.10", item: "TRMN packing boxes re used for FASB packing", inv: "0", totalPlan: "0.000", isPeachBg: true, plan: [], actual: ["0.035"] },
    ],
    deptMonthly: {
      plan: ["0.057", "0.057", "0.057", "0.057", "0.057", "0.657", "0.057", "0.057", "0.057", "0.057", "0.057", "0.057"],
      actual: ["0.091", ...Array(9).fill("0.056"), "", ""],
    },
    deptCum: {
      plan: ["0.057", "0.115", "0.172", "0.230", "0.287", "0.944", "1.002", "1.059", "1.117", "1.174", "1.232", "1.289"],
      actual: ["0.091", "0.148", "0.204", "0.261", "0.317", "0.373", "0.430", "0.486", "0.543", "0.599", "", ""],
    },
  },
  {
    department: "SRC",
    items: [
      { srNo: "8.1", item: "JB Productivity to be improved (194 Nos / Shift to 202 Nos)", inv: "0.02", totalPlan: "0.874", plan: Array(12).fill("0.073"), actual: Array(10).fill("0.000") },
      { srNo: "8.2", item: "JB Line defect ratio to be reduce (0.5 % to 0.4 %)", inv: "0", totalPlan: "0.320", plan: Array(12).fill("0.027"), actual: ["0.005", ...Array(9).fill("0.039")] },
      { srNo: "8.3", item: "JB Old machine sales - Maintenance", inv: "0", totalPlan: "0.000", isPeachBg: true, plan: [], actual: [] },
      { srNo: "8.4", item: "Material movement trolley cost reduction", inv: "0", totalPlan: "0.000", isPeachBg: true, plan: [], actual: [] },
      { srNo: "8.5", item: "SCS scrap cost reduction - Maintenance", inv: "0", totalPlan: "0.090", plan: ["", ...Array(9).fill("0.010")], actual: Array(10).fill("0.020") },
    ],
    deptMonthly: {
      plan: ["0.100", ...Array(9).fill("0.110"), "0.100", "0.100"],
      actual: ["0.025", ...Array(9).fill("0.059"), "", ""],
    },
    deptCum: {
      plan: ["0.100", "0.209", "0.319", "0.428", "0.538", "0.647", "0.757", "0.866", "0.976", "1.085", "1.185", "1.284"],
      actual: ["0.025", "0.084", "0.143", "0.202", "0.261", "0.320", "0.379", "0.438", "0.497", "0.556", "", ""],
    },
  },
  {
    department: "PE",
    items: [
      { srNo: "9.1", item: "YSD Line Accessories (PC's, Scanner, Printer) to be use in New Model Lines", inv: "0", totalPlan: "0.000", isPeachBg: true, plan: [], actual: [] },
      { srNo: "9.2", item: "YSD Line Machine Facilities (CPG, OMI) to be use in New Model Lines", inv: "0", totalPlan: "0.000", isPeachBg: true, plan: [], actual: [] },
      { srNo: "9.3", item: "Sales of not in use material", inv: "0", totalPlan: "0.000", isPeachBg: true, plan: [], actual: [] },
      { srNo: "9.4", item: "Process development cost reduction w.r.t budget", inv: "0", totalPlan: "0.000", isPeachBg: true, plan: [], actual: [] },
      { srNo: "9.5", item: "Manpower saving YY8 Line through process optimization - HV (Actual against PL to be shared - 21.04.25)", inv: "0", totalPlan: "0.300", plan: ["", ...Array(10).fill("0.030")], actual: Array(10).fill("0.015") },
      { srNo: "9.6", item: "Manpower saving YY8 Line through Process optimization- Lid Box (Offline)", inv: "0", totalPlan: "0.000", isPeachBg: true, plan: [], actual: [] },
      { srNo: "9.7", item: "Pass tape removal", inv: "0", totalPlan: "0.360", plan: ["", ...Array(9).fill("0.040")], actual: Array(10).fill("0.045") },
      { srNo: "9.8", item: "Harness Label remove from airbag - Sept (0.09)", inv: "0.22", totalPlan: "0.09", isPeachBg: true, plan: [], actual: Array(10).fill("0.024") },
    ],
    deptMonthly: {
      plan: ["0.000", ...Array(9).fill("0.070"), "0.030", "0.000"],
      actual: Array(10).fill("0.084"),
    },
    deptCum: {
      plan: ["0.000", "0.070", "0.140", "0.210", "0.280", "0.350", "0.420", "0.490", "0.560", "0.630", "0.660", "0.660"],
      actual: ["0.084", "0.168", "0.252", "0.336", "0.420", "0.504", "0.588", "0.672", "0.756", "0.840", "", ""],
    },
  },
  {
    department: "Safety",
    items: [
      { srNo: "10.1", item: "Price negotiation in anti cut gloves", inv: "0", totalPlan: "", isPeachBg: true, plan: [], actual: [] },
      { srNo: "10.2", item: "Reuse of single side papers", inv: "0", totalPlan: "", isPeachBg: true, plan: [], actual: [] },
      { srNo: "10.3", item: "Multiskilling and reduce one safety marshal (4 to 3)", inv: "0", totalPlan: "", isPeachBg: true, plan: [], actual: [] },
    ],
    deptMonthly: {
      plan: [],
      actual: [],
    },
    deptCum: {
      plan: Array(12).fill("0.000"),
      actual: Array(10).fill("0.000"),
    },
  },
  {
    department: "Finance",
    items: [
      { srNo: "11.1", item: "Hotel for Stay for Auditors (Stat) (May- 0.05 MINR)", inv: "0", totalPlan: "", isPeachBg: true, plan: [], actual: [] },
      { srNo: "11.2", item: "GST Annual Compliances FY 24-25 (Dec- 0.05 MINR)", inv: "0", totalPlan: "", isPeachBg: true, plan: [], actual: [] },
      { srNo: "11.3", item: "Travel cost reduction (May- 0.2 MINR , Aug- 0.02 MINR)", inv: "0", totalPlan: "", isPeachBg: true, plan: [], actual: [] },
      { srNo: "11.4", item: "Interest cost saving (Aug to Dec- 0.05 MINR)", inv: "0", totalPlan: "", isPeachBg: true, plan: [], actual: [] },
    ],
    deptMonthly: {
      plan: [],
      actual: [],
    },
    deptCum: {
      plan: Array(12).fill("0.000"),
      actual: Array(10).fill("0.000"),
    },
  },
  {
    department: "IT",
    items: [
      { srNo: "12.1", item: "Printing Extra Copy Charges", inv: "0", totalPlan: "", isPeachBg: true, plan: [], actual: [] },
      { srNo: "12.2", item: "VC MPLS/ Internet Charges", inv: "0", totalPlan: "", isPeachBg: true, plan: [], actual: [] },
      { srNo: "12.3", item: "Staff Mobile Bill", inv: "0", totalPlan: "", isPeachBg: true, plan: [], actual: [] },
      { srNo: "12.4", item: "Tonner Refilling", inv: "0", totalPlan: "", isPeachBg: true, plan: [], actual: [] },
      { srNo: "12.5", item: "Email renewal", inv: "0", totalPlan: "", isPeachBg: true, plan: [], actual: [] },
      { srNo: "12.6", item: "Corporate Office internet (100 MBPS line BSNL) Old Charges - 0.48 MINR/ Year, New Charge- 0.39 MINR/ Year", inv: "0", totalPlan: "", isPeachBg: true, plan: [], actual: [] },
      { srNo: "12.7", item: "Park & Posting System FI -SAP", inv: "0", totalPlan: "0.1", isPeachBg: true, plan: [], actual: [] },
    ],
    deptMonthly: {
      plan: [],
      actual: [],
    },
    deptCum: {
      plan: Array(12).fill("0.000"),
      actual: Array(10).fill("0.000"),
    },
  },
  {
    department: "D&D",
    items: [
      { srNo: "13.1", item: "Circuit length reduction - YHB", inv: "", totalPlan: "", plan: [], actual: [] },
    ],
  },
];

export const GRAND_TOTAL_2025 = {
  inv: "5.7537",
  plan: ["0.313", "0.452", "0.492", "0.494", "0.464", "1.034", "0.434", "0.433", "0.433", "0.423", "0.373", "0.343"],
  actual: ["0.342", "0.375", "0.345", "0.350", "0.350", "0.350", "0.374", "0.372", "0.362", "0.352", "", ""],
};
