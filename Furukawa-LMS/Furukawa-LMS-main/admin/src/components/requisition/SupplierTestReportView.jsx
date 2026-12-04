import requisitionApi from '../../utils/requisition/requisitionApi';
import QALabDocumentTableView from './QALabDocumentTableView';

const SUPPLIER_REPORT_API = {
    list: (params) => requisitionApi.getSupplierTestReports(params),
    create: (payload) => requisitionApi.createSupplierTestReport(payload),
    update: (id, payload) => requisitionApi.updateSupplierTestReport(id, payload),
    remove: (id) => requisitionApi.deleteSupplierTestReport(id),
};

export default function SupplierTestReportView(props) {
    return (
        <QALabDocumentTableView
            {...props}
            sectionTitle="Supplier Inspection Report"
            addButtonLabel="Add Supplier Inspection Report"
            storageKey="pdca_qa_supplier_test_reports_v2"
            api={SUPPLIER_REPORT_API}
        />
    );
}
