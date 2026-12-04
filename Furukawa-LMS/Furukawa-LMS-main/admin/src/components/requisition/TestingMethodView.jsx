import requisitionApi from '../../utils/requisition/requisitionApi';
import QALabDocumentTableView from './QALabDocumentTableView';

const TESTING_METHOD_API = {
    list: (params) => requisitionApi.getTestingMethods(params),
    create: (payload) => requisitionApi.createTestingMethod(payload),
    update: (id, payload) => requisitionApi.updateTestingMethod(id, payload),
    remove: (id) => requisitionApi.deleteTestingMethod(id),
};

export default function TestingMethodView(props) {
    return (
        <QALabDocumentTableView
            {...props}
            sectionTitle="Testing Method"
            addButtonLabel="Add Testing Method"
            storageKey="pdca_qa_testing_methods_v2"
            api={TESTING_METHOD_API}
        />
    );
}
